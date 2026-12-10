import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  increment,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase.ts';
import type {
  AgentExecutionRecord,
  Campaign,
  CasePriority,
  CaseStatus,
  EvidenceStatus,
  NeedCategory,
  OrderSupplyLine,
  ReliefOrder,
  ReliefOrderDispatchStatus,
  SahayaCase,
  ShortageItem,
  SupplyRequirement,
  UserProfile,
  VolunteerOpportunity,
  Warehouse,
} from '../types/sahaya.ts';

function generateCode(prefix: string): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  const suffix = Math.random().toString(36).slice(2, 5).toUpperCase();
  return `${prefix}-2026-${num}${suffix}`;
}

export function computeShortagesFromSupplies(supplies: SupplyRequirement[]): ShortageItem[] {
  return supplies
    .map((s) => ({
      itemName: s.itemName,
      unit: s.unit,
      shortageQty: Math.max(0, s.requestedQty - (s.fulfilledQty || 0)),
    }))
    .filter((s) => s.shortageQty > 0);
}

export async function loadPublicAndAccessibleData(params: {
  userUid?: string;
  isStaff: boolean;
}) {
  try {
    const casesQ = params.isStaff
      ? query(collection(db, 'cases'), orderBy('updatedAt', 'desc'), limit(50))
      : query(
          collection(db, 'cases'),
          where('isPublicVisible', '==', true),
          limit(40)
        );
    const warehousesQ = params.isStaff
      ? query(collection(db, 'warehouses'), limit(30))
      : query(collection(db, 'warehouses'), where('isPublicAssistancePoint', '==', true), limit(30));
    const ordersQ = params.isStaff
      ? query(collection(db, 'relief_orders'), orderBy('updatedAt', 'desc'), limit(50))
      : query(collection(db, 'relief_orders'), where('isPublicVisible', '==', true), limit(30));
    const campaignsQ = query(collection(db, 'campaigns'), where('isPublic', '==', true), limit(20));
    const volunteersQ = query(collection(db, 'volunteers'), where('isPublic', '==', true), limit(20));

    const [casesSnap, whSnap, ordersSnap, campSnap, volSnap] = await Promise.all([
      getDocs(casesQ).catch((e) => handleFirestoreError(e, OperationType.LIST, 'cases')),
      getDocs(warehousesQ).catch((e) => handleFirestoreError(e, OperationType.LIST, 'warehouses')),
      getDocs(ordersQ).catch((e) => handleFirestoreError(e, OperationType.LIST, 'relief_orders')),
      getDocs(campaignsQ).catch((e) => handleFirestoreError(e, OperationType.LIST, 'campaigns')),
      getDocs(volunteersQ).catch((e) => handleFirestoreError(e, OperationType.LIST, 'volunteers')),
    ]);

    const casesMap = new Map<string, SahayaCase>();
    casesSnap.docs.forEach((d) => {
      casesMap.set(d.id, { id: d.id, ...(d.data() as Omit<SahayaCase, 'id'>) });
    });

    // Also load reporter's own non-public cases if signed in and not staff
    if (params.userUid && !params.isStaff) {
      const myCasesQ = query(
        collection(db, 'cases'),
        where('reporterUid', '==', params.userUid),
        limit(25)
      );
      const mySnap = await getDocs(myCasesQ).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, 'cases')
      );
      mySnap.docs.forEach((d) => {
        casesMap.set(d.id, { id: d.id, ...(d.data() as Omit<SahayaCase, 'id'>) });
      });
    }

    return {
      cases: Array.from(casesMap.values()),
      warehouses: whSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Warehouse, 'id'>) })),
      orders: ordersSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReliefOrder, 'id'>) })),
      campaigns: campSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Campaign, 'id'>) })),
      volunteers: volSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<VolunteerOpportunity, 'id'>),
      })),
    };
  } catch (err) {
    throw err;
  }
}

export async function loadCaseTimeline(caseId: string) {
  const path = `cases/${caseId}/timeline`;
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function loadAgentExecutionsForCase(caseId: string, isStaff: boolean, uid?: string) {
  if (!isStaff && !uid) {
    return [];
  }
  const path = 'agent_executions';
  try {
    const q = isStaff
      ? query(collection(db, path), where('caseId', '==', caseId), limit(30))
      : query(
          collection(db, path),
          where('caseId', '==', caseId),
          where('triggeredByUid', '==', uid as string),
          limit(30)
        );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as AgentExecutionRecord) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function ensureUserProfile(params: {
  uid: string;
  displayName: string;
  email?: string | null;
  preferredLanguage: UserProfile['preferredLanguage'];
}): Promise<{ profile: UserProfile; isStaff: boolean }> {
  const isBootstrappedAdmin = params.email === 'tejeswaninandyala1104@gmail.com';
  const userRef = doc(db, 'users', params.uid);

  try {
    const existingSnap = await getDoc(userRef);
    if (existingSnap.exists()) {
      const data = existingSnap.data() as UserProfile;
      const isStaff = isBootstrappedAdmin || data.role === 'admin' || data.role === 'coordinator';
      return { profile: data, isStaff };
    }

    const safeDisplayName = (params.displayName || 'Community Member').trim().slice(0, 120) || 'Community Member';
    const newProfile: UserProfile = {
      uid: params.uid,
      displayName: safeDisplayName,
      role: isBootstrappedAdmin ? 'admin' : 'community',
      preferredLanguage: params.preferredLanguage,
    };

    await setDoc(userRef, {
      ...newProfile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (isBootstrappedAdmin) {
      await setDoc(doc(db, 'admins', params.uid), {
        uid: params.uid,
        role: 'admin',
        grantedBy: 'bootstrap',
        createdAt: serverTimestamp(),
      });
    }

    return {
      profile: newProfile,
      isStaff: isBootstrappedAdmin,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${params.uid}`);
  }
}

export async function createCasePassport(params: {
  title: string;
  communityName: string;
  district: string;
  state: string;
  landmark?: string;
  category: NeedCategory;
  reportedSituation: string;
  peopleAffected: number;
  vulnerableCount: number;
  evidenceNotes?: string;
  requiredSupplies: SupplyRequirement[];
  contactPhone?: string;
  exactAddress?: string;
  reporterUid: string;
  reporterName: string;
  isPublicVisible: boolean;
}) {
  const caseRef = doc(collection(db, 'cases'));
  const caseCode = generateCode('SAH');
  const shortages = computeShortagesFromSupplies(params.requiredSupplies);
  const evidenceStatus: EvidenceStatus = params.evidenceNotes?.trim()
    ? 'Supporting information provided'
    : 'User reported';

  const batch = writeBatch(db);

  const safePeopleAffected = Math.min(1000000, Math.max(1, Math.round(Number(params.peopleAffected) || 1)));
  const safeVulnerableCount = Math.min(1000000, Math.max(0, Math.round(Number(params.vulnerableCount) || 0)));
  const safeReporterName = (params.reporterName || 'Community Reporter').trim().slice(0, 120) || 'Community Reporter';

  batch.set(caseRef, {
    caseCode,
    title: params.title.trim().slice(0, 160),
    communityName: params.communityName.trim().slice(0, 120),
    location: {
      district: params.district.trim().slice(0, 80),
      state: params.state.trim().slice(0, 80),
      landmark: (params.landmark || '').trim().slice(0, 120),
    },
    category: params.category,
    reportedSituation: params.reportedSituation.trim().slice(0, 2000),
    peopleAffected: safePeopleAffected,
    vulnerableCount: safeVulnerableCount,
    evidenceStatus,
    evidenceNotes: (params.evidenceNotes || '').trim().slice(0, 1000),
    requiredSupplies: params.requiredSupplies.slice(0, 10),
    remainingShortages: shortages.slice(0, 10),
    priority: 'MEDIUM' as CasePriority,
    status: 'REPORTED' as CaseStatus,
    nextPendingStep: 'Run Signal Scout & Trust Verification review',
    nextResponsibleRole: 'Operations Reviewer',
    reporterUid: params.reporterUid,
    reporterName: safeReporterName,
    isPublicVisible: params.isPublicVisible,
    isSimulated: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Isolated PII contact document (Pillar 6 & Pillar 7 Atomicity)
  const contactRef = doc(db, 'case_contacts', caseRef.id);
  batch.set(contactRef, {
    caseId: caseRef.id,
    reporterUid: params.reporterUid,
    contactPhone: (params.contactPhone || '').trim().slice(0, 32),
    exactAddress: (params.exactAddress || '').trim().slice(0, 300),
    createdAt: serverTimestamp(),
  });

  const timelineRef = doc(collection(db, `cases/${caseRef.id}/timeline`));
  batch.set(timelineRef, {
    caseId: caseRef.id,
    actorUid: params.reporterUid,
    actorName: safeReporterName,
    actorRole: 'Reporter',
    actionType: 'CASE_REPORTED',
    fromStatus: '',
    toStatus: 'REPORTED',
    summary: `Case Passport ${caseCode} created for ${params.communityName.trim()} (${safePeopleAffected} people affected).`.slice(0, 600),
    evidenceNote: (params.evidenceNotes?.trim() || 'Initial community report submitted.').slice(0, 600),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return { caseId: caseRef.id, caseCode };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `cases/${caseRef.id}`);
  }
}

export async function saveSwarmRunResults(params: {
  targetCase: SahayaCase;
  actorUid: string;
  actorName: string;
  executions: AgentExecutionRecord[];
  updatedAnalysis: NonNullable<SahayaCase['aiAnalysis']>;
  weatherConsiderations: NonNullable<SahayaCase['weatherConsiderations']>;
  remainingShortages: ShortageItem[];
  suggestedEvidenceStatus: EvidenceStatus;
  recommendedPriority: CasePriority;
}) {
  const batch = writeBatch(db);
  const caseRef = doc(db, 'cases', params.targetCase.id);

  const nextStatus: CaseStatus =
    params.targetCase.status === 'REPORTED' ? 'UNDER REVIEW' : params.targetCase.status;

  batch.update(caseRef, {
    aiAnalysis: params.updatedAnalysis,
    weatherConsiderations: params.weatherConsiderations,
    remainingShortages: params.remainingShortages.slice(0, 10),
    evidenceStatus:
      params.targetCase.evidenceStatus === 'Human verified'
        ? 'Human verified'
        : params.suggestedEvidenceStatus,
    priority: params.recommendedPriority,
    status: nextStatus,
    nextPendingStep:
      params.targetCase.evidenceStatus === 'Human verified'
        ? 'Review proposed allocation and create Relief Order'
        : 'Human coordinator verification required',
    nextResponsibleRole: 'Operations Coordinator',
    updatedAt: serverTimestamp(),
  });

  for (const exec of params.executions) {
    const execRef = doc(db, 'agent_executions', exec.executionId);
    batch.set(execRef, {
      executionId: exec.executionId,
      caseId: exec.caseId,
      agentName: exec.agentName,
      status: exec.status,
      triggeredByUid: params.actorUid,
      inputSummary: (exec.inputSummary || '').slice(0, 500),
      outputSummary: exec.outputSummary.slice(0, 1500),
      confidenceNote: (exec.confidenceNote || '').slice(0, 300),
      humanApprovalRequired: exec.humanApprovalRequired,
      createdAt: serverTimestamp(),
    });
  }

  const timelineRef = doc(collection(db, `cases/${params.targetCase.id}/timeline`));
  batch.set(timelineRef, {
    caseId: params.targetCase.id,
    actorUid: params.actorUid,
    actorName: params.actorName,
    actorRole: 'Coordinator + AI Swarm',
    actionType: 'SWARM_INTELLIGENCE_RUN',
    fromStatus: params.targetCase.status,
    toStatus: nextStatus,
    summary: `Executed ${params.executions.length} intelligence agents (Signal Scout, Trust, Weather, Resource, Fairness, Coordinator, Proof).`,
    executionId: params.executions[0]?.executionId || '',
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `cases/${params.targetCase.id}`);
  }
}

export async function transitionCasePassport(params: {
  targetCase: SahayaCase;
  actorUid: string;
  actorName: string;
  actorRole: string;
  newStatus: CaseStatus;
  newEvidenceStatus?: EvidenceStatus;
  newPriority?: CasePriority;
  approvedActionPlan?: string;
  finalOutcome?: string;
  nextPendingStep: string;
  nextResponsibleRole: string;
  summary: string;
  evidenceNote?: string;
  recipientConfirmation?: SahayaCase['recipientConfirmation'];
}) {
  // Enforce Proof-to-Action resolution guard
  if (params.newStatus === 'RESOLVED') {
    const confirmed = params.recipientConfirmation?.confirmed ?? params.targetCase.recipientConfirmation?.confirmed;
    if (!confirmed) {
      throw new Error(
        'Proof-to-Action rule: A case cannot be marked RESOLVED without recorded recipient confirmation and fulfilment evidence.'
      );
    }
  }

  const batch = writeBatch(db);
  const caseRef = doc(db, 'cases', params.targetCase.id);

  const patch: Record<string, unknown> = {
    status: params.newStatus,
    nextPendingStep: params.nextPendingStep.slice(0, 200),
    nextResponsibleRole: params.nextResponsibleRole.slice(0, 100),
    updatedAt: serverTimestamp(),
  };

  if (params.newEvidenceStatus) patch.evidenceStatus = params.newEvidenceStatus;
  if (params.newPriority) patch.priority = params.newPriority;
  if (params.approvedActionPlan !== undefined) patch.approvedActionPlan = params.approvedActionPlan.slice(0, 2000);
  if (params.finalOutcome !== undefined) patch.finalOutcome = params.finalOutcome.slice(0, 1000);
  if (params.recipientConfirmation !== undefined) patch.recipientConfirmation = params.recipientConfirmation;
  if (!params.targetCase.assignedCoordinatorId) {
    patch.assignedCoordinatorId = params.actorUid;
    patch.assignedCoordinatorName = params.actorName;
  }

  batch.update(caseRef, patch);

  const timelineRef = doc(collection(db, `cases/${params.targetCase.id}/timeline`));
  batch.set(timelineRef, {
    caseId: params.targetCase.id,
    actorUid: params.actorUid,
    actorName: params.actorName,
    actorRole: params.actorRole,
    actionType: `STATUS_${params.newStatus.replace(/\s+/g, '_')}`,
    fromStatus: params.targetCase.status,
    toStatus: params.newStatus,
    summary: params.summary.slice(0, 600),
    evidenceNote: (params.evidenceNote || '').slice(0, 600),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `cases/${params.targetCase.id}`);
  }
}

export async function recordReporterConfirmation(params: {
  targetCase: SahayaCase;
  actorUid: string;
  actorName: string;
  notes: string;
}) {
  const batch = writeBatch(db);
  const caseRef = doc(db, 'cases', params.targetCase.id);

  batch.update(caseRef, {
    recipientConfirmation: {
      confirmed: true,
      confirmedBy: params.actorName.slice(0, 120),
      notes: params.notes.trim().slice(0, 600),
      confirmedAt: new Date().toISOString(),
    },
    updatedAt: serverTimestamp(),
  });

  const timelineRef = doc(collection(db, `cases/${params.targetCase.id}/timeline`));
  batch.set(timelineRef, {
    caseId: params.targetCase.id,
    actorUid: params.actorUid,
    actorName: params.actorName.slice(0, 120),
    actorRole: 'Reporter',
    actionType: 'RECIPIENT_CONFIRMED',
    fromStatus: params.targetCase.status,
    toStatus: params.targetCase.status,
    summary: `Recipient confirmation recorded by ${params.actorName}.`,
    evidenceNote: params.notes.trim().slice(0, 600),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `cases/${params.targetCase.id}`);
  }
}

export async function createReliefOrderRecord(params: {
  targetCase: SahayaCase;
  warehouse: Warehouse;
  lines: OrderSupplyLine[];
  actorUid: string;
  actorName: string;
  initialStatus: ReliefOrderDispatchStatus;
}) {
  const orderRef = doc(collection(db, 'relief_orders'));
  const orderCode = generateCode('ORD');
  const batch = writeBatch(db);

  const safeActorName = (params.actorName || 'Coordinator').trim().slice(0, 120) || 'Coordinator';
  const safeDestination = `${params.targetCase.communityName}, ${params.targetCase.location.district}, ${params.targetCase.location.state}`
    .trim()
    .slice(0, 200);
  const safeWarehouseName = params.warehouse.name.trim().slice(0, 140);

  batch.set(orderRef, {
    orderCode,
    caseId: params.targetCase.id,
    caseCode: params.targetCase.caseCode,
    sourceWarehouseId: params.warehouse.id,
    sourceWarehouseName: safeWarehouseName,
    destination: safeDestination,
    requestedSupplies: params.lines.slice(0, 10),
    approvedQuantities: params.initialStatus === 'APPROVED' ? params.lines.slice(0, 10) : [],
    assignedCoordinatorId: params.actorUid,
    assignedCoordinatorName: safeActorName,
    dispatchStatus: params.initialStatus,
    deliveryStatus:
      params.initialStatus === 'APPROVED' ? 'Approved — Awaiting dispatch' : 'Pending coordinator review',
    responsibleUserUid: params.actorUid,
    responsibleUserName: safeActorName,
    cancellationReason: '',
    completionEvidence: '',
    isPublicVisible: params.targetCase.isPublicVisible,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const caseRef = doc(db, 'cases', params.targetCase.id);
  const newCaseStatus: CaseStatus =
    params.initialStatus === 'APPROVED' ? 'APPROVED' : 'ACTION PROPOSED';
  batch.update(caseRef, {
    status: newCaseStatus,
    assignedCoordinatorId: params.actorUid,
    assignedCoordinatorName: safeActorName,
    nextPendingStep: (
      params.initialStatus === 'APPROVED'
        ? `Dispatch relief order ${orderCode} from ${safeWarehouseName}`
        : `Review and approve relief order ${orderCode}`
    ).slice(0, 200),
    nextResponsibleRole: 'Dispatch Coordinator',
    updatedAt: serverTimestamp(),
  });

  const timelineRef = doc(collection(db, `cases/${params.targetCase.id}/timeline`));
  batch.set(timelineRef, {
    caseId: params.targetCase.id,
    actorUid: params.actorUid,
    actorName: safeActorName,
    actorRole: 'Coordinator',
    actionType: 'RELIEF_ORDER_CREATED',
    fromStatus: params.targetCase.status,
    toStatus: newCaseStatus,
    summary: `Created Relief Order ${orderCode} from ${safeWarehouseName} (${params.lines
      .map((l) => `${l.quantity} ${l.unit} ${l.itemName}`)
      .join(', ')}).`.slice(0, 600),
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return { orderId: orderRef.id, orderCode };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `relief_orders/${orderRef.id}`);
  }
}

export async function updateReliefOrderStatus(params: {
  order: ReliefOrder;
  targetCase?: SahayaCase;
  warehouse?: Warehouse;
  newStatus: ReliefOrderDispatchStatus;
  actorUid: string;
  actorName: string;
  cancellationReason?: string;
  completionEvidence?: string;
}) {
  if (params.newStatus === 'DELIVERED' && !params.completionEvidence?.trim()) {
    throw new Error('Completion evidence is required before marking a relief order DELIVERED.');
  }
  if (params.newStatus === 'CANCELLED' && !params.cancellationReason?.trim()) {
    throw new Error('A cancellation reason is required when cancelling a relief order.');
  }

  const batch = writeBatch(db);
  const orderRef = doc(db, 'relief_orders', params.order.id);

  const deliveryMap: Record<ReliefOrderDispatchStatus, string> = {
    DRAFT: 'Draft prepared',
    PENDING_REVIEW: 'Pending coordinator review',
    APPROVED: 'Approved — Ready for loading',
    REJECTED: 'Rejected by reviewer',
    DISPATCHED: 'Dispatched from warehouse',
    IN_TRANSIT: 'In transit to community',
    DELAYED: 'Delayed — Coordinator attention needed',
    DELIVERED: 'Delivered with completion evidence',
    CANCELLED: 'Cancelled',
  };

  const approvedQty =
    params.newStatus === 'APPROVED' && params.order.approvedQuantities.length === 0
      ? params.order.requestedSupplies
      : params.order.approvedQuantities;

  batch.update(orderRef, {
    dispatchStatus: params.newStatus,
    deliveryStatus: deliveryMap[params.newStatus],
    approvedQuantities: approvedQty,
    cancellationReason: (params.cancellationReason?.trim() || params.order.cancellationReason || '').slice(0, 400),
    completionEvidence: (params.completionEvidence?.trim() || params.order.completionEvidence || '').slice(0, 600),
    updatedAt: serverTimestamp(),
  });

  // Update warehouse inventory deterministically when APPROVED or DELIVERED
  if (params.warehouse && (params.newStatus === 'APPROVED' || params.newStatus === 'DELIVERED')) {
    const whRef = doc(db, 'warehouses', params.warehouse.id);
    const updatedItems = params.warehouse.items.map((item) => {
      const line = params.order.requestedSupplies.find(
        (l) => l.itemName.toLowerCase() === item.itemName.toLowerCase()
      );
      if (!line) return item;
      if (params.newStatus === 'APPROVED' && params.order.dispatchStatus !== 'APPROVED') {
        const reserve = Math.min(line.quantity, Math.max(0, item.availableQty - item.reservedQty));
        return { ...item, reservedQty: item.reservedQty + reserve };
      }
      if (params.newStatus === 'DELIVERED') {
        return {
          ...item,
          availableQty: Math.max(0, item.availableQty - line.quantity),
          reservedQty: Math.max(0, item.reservedQty - line.quantity),
        };
      }
      return item;
    });
    batch.update(whRef, {
      items: updatedItems,
      updatedAt: serverTimestamp(),
    });
  }

  // Synchronize Case Passport fulfilled quantities and remaining shortages
  if (params.targetCase) {
    const caseRef = doc(db, 'cases', params.targetCase.id);
    let nextCaseStatus = params.targetCase.status;
    let updatedSupplies = params.targetCase.requiredSupplies;
    let updatedShortages = params.targetCase.remainingShortages;
    let nextPendingStep = params.targetCase.nextPendingStep || 'Monitor relief order';

    if (params.newStatus === 'DISPATCHED' || params.newStatus === 'IN_TRANSIT') {
      nextCaseStatus = 'IN PROGRESS';
      nextPendingStep = `Confirm arrival and delivery of ${params.order.orderCode}`;
    } else if (params.newStatus === 'DELIVERED') {
      updatedSupplies = params.targetCase.requiredSupplies.map((req) => {
        const deliveredLine = params.order.requestedSupplies.find(
          (l) => l.itemName.toLowerCase() === req.itemName.toLowerCase()
        );
        if (!deliveredLine) return req;
        return {
          ...req,
          fulfilledQty: Math.min(req.requestedQty, (req.fulfilledQty || 0) + deliveredLine.quantity),
        };
      });
      updatedShortages = computeShortagesFromSupplies(updatedSupplies);
      // Never auto-mark RESOLVED without recipient confirmation!
      nextCaseStatus = updatedShortages.length > 0 ? 'PARTIALLY RESOLVED' : 'IN PROGRESS';
      nextPendingStep =
        updatedShortages.length > 0
          ? `Address remaining shortages (${updatedShortages.length} lines) & record recipient confirmation`
          : 'Record recipient confirmation to close Case Passport';
    }

    batch.update(caseRef, {
      status: nextCaseStatus,
      requiredSupplies: updatedSupplies,
      remainingShortages: updatedShortages,
      nextPendingStep: nextPendingStep.slice(0, 200),
      updatedAt: serverTimestamp(),
    });

    const timelineRef = doc(collection(db, `cases/${params.targetCase.id}/timeline`));
    batch.set(timelineRef, {
      caseId: params.targetCase.id,
      actorUid: params.actorUid,
      actorName: (params.actorName || 'Logistics Coordinator').trim().slice(0, 120) || 'Logistics Coordinator',
      actorRole: 'Logistics Coordinator',
      actionType: `ORDER_${params.newStatus}`,
      fromStatus: params.targetCase.status,
      toStatus: nextCaseStatus,
      summary: `Relief Order ${params.order.orderCode} updated to ${params.newStatus}.`.slice(0, 600),
      evidenceNote: (
        params.completionEvidence?.trim() ||
        params.cancellationReason?.trim() ||
        deliveryMap[params.newStatus]
      ).slice(0, 600),
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `relief_orders/${params.order.id}`);
  }
}

export async function recordDemoQrContribution(params: {
  campaign: Campaign;
  amountInr: number;
  demoReferenceId: string;
  donorUid: string;
  donorDisplayName: string;
}) {
  const batch = writeBatch(db);
  const contribRef = doc(collection(db, 'contributions'));
  const contributionCode = generateCode('DEMO');

  batch.set(contribRef, {
    contributionCode,
    campaignId: params.campaign.id,
    caseId: params.campaign.linkedCaseId || '',
    donorUid: params.donorUid,
    donorDisplayName: params.donorDisplayName.slice(0, 120),
    amountInr: Math.round(params.amountInr),
    paymentMode: 'DEMO_QR_UPI',
    demoReferenceId: params.demoReferenceId,
    status: 'DEMO_VERIFIED',
    createdAt: serverTimestamp(),
  });

  const campRef = doc(db, 'campaigns', params.campaign.id);
  batch.update(campRef, {
    raisedAmountInr: increment(Math.round(params.amountInr)),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return contributionCode;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `contributions/${contribRef.id}`);
  }
}

export async function signupForVolunteerOpportunity(params: {
  opportunity: VolunteerOpportunity;
  userUid: string;
  volunteerName: string;
  availability: string;
  skills: string;
}) {
  const batch = writeBatch(db);
  const signupRef = doc(collection(db, 'volunteer_signups'));

  batch.set(signupRef, {
    opportunityId: params.opportunity.id,
    userUid: params.userUid,
    volunteerName: (params.volunteerName || 'Volunteer').trim().slice(0, 120) || 'Volunteer',
    availability: (params.availability || 'Immediate').trim().slice(0, 120) || 'Immediate',
    skills: params.skills.trim().slice(0, 200),
    status: 'REGISTERED',
    createdAt: serverTimestamp(),
  });

  const oppRef = doc(db, 'volunteers', params.opportunity.id);
  batch.update(oppRef, {
    slotsFilled: increment(1),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `volunteer_signups/${signupRef.id}`);
  }
}

export async function seedInitialSahayaRecords(actorUid: string, actorName: string) {
  const c1Ref = doc(db, 'cases', 'case_sim_godavari_water');
  const c2Ref = doc(db, 'cases', 'case_sim_cuddalore_med');
  const c3Ref = doc(db, 'cases', 'case_sim_wayanad_shelter');
  const o1Ref = doc(db, 'relief_orders', 'order_sim_1');

  // Preserve original createdAt timestamps if simulated records already exist so
  // re-running "Load Simulated Scenario" passes immutable createdAt Firestore rules.
  const [c1Snap, c2Snap, c3Snap, o1Snap] = await Promise.all([
    getDoc(c1Ref),
    getDoc(c2Ref),
    getDoc(c3Ref),
    getDoc(o1Ref),
  ]);

  const batch = writeBatch(db);

  const wh1Ref = doc(db, 'warehouses', 'wh_vizag_hub');
  const wh2Ref = doc(db, 'warehouses', 'wh_chennai_hub');
  const wh3Ref = doc(db, 'warehouses', 'wh_wayanad_hub');

  batch.set(wh1Ref, {
    warehouseCode: 'WH-VIZAG-01',
    name: 'Visakhapatnam Coastal Relief Depot',
    city: 'Visakhapatnam',
    state: 'Andhra Pradesh',
    lat: 17.6868,
    lng: 83.2185,
    managerName: 'K. Srinivas Rao',
    items: [
      { sku: 'WTR-20L', itemName: 'Clean Drinking Water Jerrycans', category: 'Water & Sanitation', unit: 'units', availableQty: 850, reservedQty: 120 },
      { sku: 'MED-KIT', itemName: 'Emergency First-Aid Kits', category: 'Medical Aid', unit: 'kits', availableQty: 240, reservedQty: 30 },
      { sku: 'RAT-DRY', itemName: 'Family Dry Ration Packs', category: 'Food & Rations', unit: 'packs', availableQty: 420, reservedQty: 50 },
      { sku: 'SOL-LNT', itemName: 'Solar Lanterns', category: 'Power & Communications', unit: 'units', availableQty: 180, reservedQty: 20 },
    ],
    isPublicAssistancePoint: true,
    updatedAt: serverTimestamp(),
  });

  batch.set(wh2Ref, {
    warehouseCode: 'WH-CHN-02',
    name: 'Chennai North Humanitarian Hub',
    city: 'Chennai',
    state: 'Tamil Nadu',
    lat: 13.0827,
    lng: 80.2707,
    managerName: 'Meenakshi Sundaram',
    items: [
      { sku: 'WTR-20L', itemName: 'Clean Drinking Water Jerrycans', category: 'Water & Sanitation', unit: 'units', availableQty: 600, reservedQty: 0 },
      { sku: 'SHL-TRP', itemName: 'Waterproof Shelter Tarpaulins', category: 'Shelter & Bedding', unit: 'sheets', availableQty: 320, reservedQty: 40 },
      { sku: 'MED-ORS', itemName: 'ORS & Cholera Prevention Kits', category: 'Medical Aid', unit: 'kits', availableQty: 500, reservedQty: 0 },
    ],
    isPublicAssistancePoint: true,
    updatedAt: serverTimestamp(),
  });

  batch.set(wh3Ref, {
    warehouseCode: 'WH-WYD-03',
    name: 'Wayanad Hill Aid Staging Point',
    city: 'Wayanad',
    state: 'Kerala',
    lat: 11.6854,
    lng: 76.132,
    managerName: 'Arjun Menon',
    items: [
      { sku: 'SHL-BLK', itemName: 'Thermal Relief Blankets', category: 'Shelter & Bedding', unit: 'blankets', availableQty: 450, reservedQty: 60 },
      { sku: 'RAT-DRY', itemName: 'Family Dry Ration Packs', category: 'Food & Rations', unit: 'packs', availableQty: 280, reservedQty: 0 },
    ],
    isPublicAssistancePoint: true,
    updatedAt: serverTimestamp(),
  });

  const safeActorName = (actorName || 'Coordinator').trim().slice(0, 120) || 'Coordinator';

  batch.set(c1Ref, {
    caseCode: 'SAH-2026-1041',
    title: 'Saline intrusion contaminating drinking wells in Kakinada coastal wards',
    communityName: 'Uppada Fisherfolk Settlement',
    location: { district: 'Kakinada', state: 'Andhra Pradesh', landmark: 'Near Uppada Coastal Cyclone Shelter', lat: 16.9891, lng: 82.2475 },
    category: 'Water & Sanitation',
    reportedSituation: 'Tidal surge inundated 4 community borewells. 340 residents including 65 children and elderly need immediate potable water and ORS kits for 72 hours.',
    peopleAffected: 340,
    vulnerableCount: 65,
    evidenceStatus: 'Human verified',
    evidenceNotes: 'Verified by District Panchayat Water Engineer with salinity test log.',
    requiredSupplies: [
      { itemName: 'Clean Drinking Water Jerrycans', unit: 'units', requestedQty: 350, fulfilledQty: 120 },
      { itemName: 'ORS & Cholera Prevention Kits', unit: 'kits', requestedQty: 150, fulfilledQty: 0 },
    ],
    remainingShortages: [
      { itemName: 'Clean Drinking Water Jerrycans', unit: 'units', shortageQty: 230 },
      { itemName: 'ORS & Cholera Prevention Kits', unit: 'kits', shortageQty: 150 },
    ],
    priority: 'CRITICAL',
    status: 'PARTIALLY RESOLVED',
    approvedActionPlan: 'Phase 1 dispatched 120 water jerrycans from Visakhapatnam Depot. Phase 2 requires 230 more jerrycans and 150 ORS kits from Chennai North Hub.',
    assignedCoordinatorId: actorUid,
    assignedCoordinatorName: safeActorName,
    nextPendingStep: 'Approve Phase 2 Relief Order for remaining water & ORS shortages',
    nextResponsibleRole: 'Operations Coordinator',
    reporterUid: c1Snap.exists() ? (c1Snap.data().reporterUid ?? actorUid) : actorUid,
    reporterName: c1Snap.exists() ? (c1Snap.data().reporterName ?? safeActorName) : safeActorName,
    isPublicVisible: true,
    isSimulated: true,
    createdAt: c1Snap.exists() ? (c1Snap.data().createdAt ?? serverTimestamp()) : serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(c2Ref, {
    caseCode: 'SAH-2026-1042',
    title: 'Primary health sub-centre power outage & trauma kit shortage',
    communityName: 'Cuddalore Silver Beach Ward 4',
    location: { district: 'Cuddalore', state: 'Tamil Nadu', landmark: 'PHC Ward 4 Annex', lat: 11.748, lng: 79.7714 },
    category: 'Medical Aid',
    reportedSituation: 'Feeder transformer fault left local clinic without backup lighting or sterile dressing kits. 180 outpatient families impacted.',
    peopleAffected: 180,
    vulnerableCount: 42,
    evidenceStatus: 'Supporting information provided',
    evidenceNotes: 'PHC nurse submitted requisition note; awaiting coordinator phone check.',
    requiredSupplies: [
      { itemName: 'Emergency First-Aid Kits', unit: 'kits', requestedQty: 80, fulfilledQty: 0 },
      { itemName: 'Solar Lanterns', unit: 'units', requestedQty: 40, fulfilledQty: 0 },
    ],
    remainingShortages: [
      { itemName: 'Emergency First-Aid Kits', unit: 'kits', shortageQty: 80 },
      { itemName: 'Solar Lanterns', unit: 'units', shortageQty: 40 },
    ],
    priority: 'HIGH',
    status: 'UNDER REVIEW',
    nextPendingStep: 'Run Multi-Agent Swarm analysis & verify PHC nurse requisition',
    nextResponsibleRole: 'Verification Reviewer',
    reporterUid: c2Snap.exists() ? (c2Snap.data().reporterUid ?? actorUid) : actorUid,
    reporterName: c2Snap.exists() ? (c2Snap.data().reporterName ?? safeActorName) : safeActorName,
    isPublicVisible: true,
    isSimulated: true,
    createdAt: c2Snap.exists() ? (c2Snap.data().createdAt ?? serverTimestamp()) : serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(c3Ref, {
    caseCode: 'SAH-2026-1043',
    title: 'Temporary hillside shelter tarpaulins & dry rations for displaced families',
    communityName: 'Meppadi Relief Camp B',
    location: { district: 'Wayanad', state: 'Kerala', landmark: 'Meppadi Government School Hall', lat: 11.6854, lng: 76.132 },
    category: 'Shelter & Bedding',
    reportedSituation: 'Heavy rains forced 28 families to relocate to Meppadi school camp. Need dry rations and blankets before nightfall.',
    peopleAffected: 115,
    vulnerableCount: 30,
    evidenceStatus: 'Human verified',
    evidenceNotes: 'Confirmed by camp coordinator Arjun Menon.',
    requiredSupplies: [
      { itemName: 'Thermal Relief Blankets', unit: 'blankets', requestedQty: 120, fulfilledQty: 0 },
      { itemName: 'Family Dry Ration Packs', unit: 'packs', requestedQty: 60, fulfilledQty: 0 },
    ],
    remainingShortages: [
      { itemName: 'Thermal Relief Blankets', unit: 'blankets', shortageQty: 120 },
      { itemName: 'Family Dry Ration Packs', unit: 'packs', shortageQty: 60 },
    ],
    priority: 'HIGH',
    status: 'APPROVED',
    approvedActionPlan: 'Dispatch 120 thermal blankets and 60 dry ration packs from Wayanad Staging Point.',
    assignedCoordinatorId: actorUid,
    assignedCoordinatorName: safeActorName,
    nextPendingStep: 'Dispatch Relief Order ORD-2026-4101 and record delivery confirmation',
    nextResponsibleRole: 'Dispatch Coordinator',
    reporterUid: c3Snap.exists() ? (c3Snap.data().reporterUid ?? actorUid) : actorUid,
    reporterName: c3Snap.exists() ? (c3Snap.data().reporterName ?? safeActorName) : safeActorName,
    isPublicVisible: true,
    isSimulated: true,
    createdAt: c3Snap.exists() ? (c3Snap.data().createdAt ?? serverTimestamp()) : serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(o1Ref, {
    orderCode: 'ORD-2026-4101',
    caseId: 'case_sim_wayanad_shelter',
    caseCode: 'SAH-2026-1043',
    sourceWarehouseId: 'wh_wayanad_hub',
    sourceWarehouseName: 'Wayanad Hill Aid Staging Point',
    destination: 'Meppadi Relief Camp B, Wayanad, Kerala',
    requestedSupplies: [
      { itemName: 'Thermal Relief Blankets', unit: 'blankets', quantity: 120 },
      { itemName: 'Family Dry Ration Packs', unit: 'packs', quantity: 60 },
    ],
    approvedQuantities: [
      { itemName: 'Thermal Relief Blankets', unit: 'blankets', quantity: 120 },
      { itemName: 'Family Dry Ration Packs', unit: 'packs', quantity: 60 },
    ],
    assignedCoordinatorId: actorUid,
    assignedCoordinatorName: safeActorName,
    dispatchStatus: 'APPROVED',
    deliveryStatus: 'Approved — Ready for loading',
    responsibleUserUid: actorUid,
    responsibleUserName: safeActorName,
    cancellationReason: '',
    completionEvidence: '',
    isPublicVisible: true,
    createdAt: o1Snap.exists() ? (o1Snap.data().createdAt ?? serverTimestamp()) : serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const camp1Ref = doc(db, 'campaigns', 'camp_clean_water_kakinada');
  const camp2Ref = doc(db, 'campaigns', 'camp_medical_cuddalore');

  batch.set(camp1Ref, {
    campaignCode: 'CMP-WTR-101',
    title: 'Clean Drinking Water & Filtration for Uppada Coastal Wards',
    description: 'Supports Case SAH-2026-1041 with emergency 20L potable water jerrycans and ORS prevention kits.',
    linkedCaseId: 'case_sim_godavari_water',
    linkedCaseCode: 'SAH-2026-1041',
    category: 'Water & Sanitation',
    location: 'Kakinada, Andhra Pradesh',
    targetAmountInr: 180000,
    raisedAmountInr: 74500,
    status: 'VERIFIED',
    imagePath: '/src/assets/images/campaign_clean_water_1796880143693.jpg',
    isPublic: true,
    updatedAt: serverTimestamp(),
  });

  batch.set(camp2Ref, {
    campaignCode: 'CMP-MED-102',
    title: 'Mobile First-Aid Kits & Solar Lighting for Rural Clinics',
    description: 'Supports Case SAH-2026-1042 with sterile trauma kits and solar clinic lanterns.',
    linkedCaseId: 'case_sim_cuddalore_med',
    linkedCaseCode: 'SAH-2026-1042',
    category: 'Medical Aid',
    location: 'Cuddalore, Tamil Nadu',
    targetAmountInr: 125000,
    raisedAmountInr: 42000,
    status: 'VERIFIED',
    imagePath: '/src/assets/images/campaign_medical_kits_1796880142643.jpg',
    isPublic: true,
    updatedAt: serverTimestamp(),
  });

  const vol1Ref = doc(db, 'volunteers', 'vol_sim_water_dist');
  const vol2Ref = doc(db, 'volunteers', 'vol_sim_triage_verify');

  batch.set(vol1Ref, {
    title: 'Water Filtration & Distribution Support',
    location: 'Kakinada Coastal Ward, Andhra Pradesh',
    linkedCaseId: 'case_sim_godavari_water',
    skillsNeeded: 'Local Telugu speaking, water quality logbook recording',
    slotsTotal: 15,
    slotsFilled: 6,
    status: 'OPEN',
    isPublic: true,
    updatedAt: serverTimestamp(),
  });

  batch.set(vol2Ref, {
    title: 'Relief Camp Check-In & Shelter Coordination',
    location: 'Meppadi School Hall, Wayanad, Kerala',
    linkedCaseId: 'case_sim_wayanad_shelter',
    skillsNeeded: 'Malayalam speaking, family registration & ration inventory',
    slotsTotal: 10,
    slotsFilled: 4,
    status: 'OPEN',
    isPublic: true,
    updatedAt: serverTimestamp(),
  });

  const t1Ref = doc(collection(db, 'cases/case_sim_godavari_water/timeline'));
  batch.set(t1Ref, {
    caseId: 'case_sim_godavari_water',
    actorUid,
    actorName,
    actorRole: 'Coordinator',
    actionType: 'PARTIAL_DELIVERY_LOGGED',
    fromStatus: 'IN PROGRESS',
    toStatus: 'PARTIALLY RESOLVED',
    summary: 'Phase 1 delivery of 120 water jerrycans confirmed at Uppada Shelter. 230 jerrycans and 150 ORS kits remain outstanding.',
    evidenceNote: 'Signed receipt #UPP-091 by Panchayat Secretary.',
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'seed_batch');
  }
}
