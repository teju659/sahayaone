import type { LanguageCode } from '../types/sahaya.ts';

export interface TranslationBundle {
  tagline: string;
  heroTitle: string;
  heroSubtitle: string;
  reportEmergency: string;
  requestSupplies: string;
  trackMyCase: string;
  nearbyAssistance: string;
  volunteerTitle: string;
  campaignsTitle: string;
  askPip: string;
  pipGreeting: string;
  signInAction: string;
  signOutAction: string;
  navCommunity: string;
  navOperations: string;
  navPassports: string;
  navOrders: string;
  demoPaymentBanner: string;
}

const EN_BUNDLE: TranslationBundle = {
  tagline: 'Every Need Has a Next Step.',
  heroTitle: 'Verified humanitarian coordination from report to confirmation.',
  heroSubtitle:
    'SAHAYA ONE connects community emergency reports, warehouse stock, safer route checks, and human coordinators in one accountable Case Passport.',
  reportEmergency: 'Report an Emergency',
  requestSupplies: 'Request Essential Supplies',
  trackMyCase: 'Track My Case',
  nearbyAssistance: 'Find Nearby Verified Assistance',
  volunteerTitle: 'Volunteer Opportunities',
  campaignsTitle: 'Support a Verified Campaign',
  askPip: 'Ask Pip Assistant',
  pipGreeting:
    'Hello! I am Pip. I can help you report an emergency, check your Case ID, or find nearby verified aid in your language.',
  signInAction: 'Sign In',
  signOutAction: 'Sign Out',
  navCommunity: 'Community',
  navOperations: 'Command Centre',
  navPassports: 'Case Passports',
  navOrders: 'Relief Orders',
  demoPaymentBanner: 'Demo QR Payment Mode — No real money is processed.',
};

const TRANSLATIONS: Record<LanguageCode, Partial<TranslationBundle>> = {
  en: EN_BUNDLE,
  te: {
    tagline: 'ప్రతి అవసరానికి ఒక తదుపరి అడుగు ఉంది.',
    heroTitle: 'సమాచారం నుండి సహాయం అందే వరకు పూర్తి బాధ్యతాయుతమైన సమన్వయం.',
    heroSubtitle:
      'SAHAYA ONE అత్యవసర ఫిర్యాదులు, గిడ్డంగి నిల్వలు, వాతావరణ మార్గ సూచనలు మరియు సమన్వయకర్తలను ఒకే కేస్ పాస్‌పోర్ట్ ద్వారా అనుసంధానిస్తుంది.',
    reportEmergency: 'అత్యవసర పరిస్థితిని నివేదించండి',
    requestSupplies: 'అవసరమైన సామగ్రిని అభ్యర్థించండి',
    trackMyCase: 'నా కేసును ట్రాక్ చేయండి',
    nearbyAssistance: 'సమీపంలోని ధృవీకరించిన సహాయ కేంద్రాలు',
    volunteerTitle: 'వాలంటీర్ అవకాశాలు',
    campaignsTitle: 'ధృవీకరించిన సహాయ ప్రచారానికి మద్దతు ఇవ్వండి',
    askPip: 'పిప్ సహాయకుడిని అడగండి',
    pipGreeting: 'నమస్కారం! నేను పిప్. అత్యవసర నివేదిక ఇవ్వడానికి లేదా మీ కేసు స్థితిని తెలుసుకోవడానికి నేను సహాయం చేస్తాను.',
    signInAction: 'సైన్ ఇన్',
    navCommunity: 'కమ్యూనిటీ',
    navOperations: 'కమాండ్ సెంటర్',
    navPassports: 'కేస్ పాస్‌పోర్ట్',
    navOrders: 'సహాయ ఆర్డర్లు',
  },
  hi: {
    tagline: 'हर ज़रूरत का एक अगला कदम होता है।',
    heroTitle: 'रिपोर्ट से लेकर पुष्टि तक सत्यापित मानवीय सहायता समन्वय।',
    heroSubtitle:
      'SAHAYA ONE सामुदायिक आपातकालीन रिपोर्ट, गोदाम स्टॉक, सुरक्षित मार्ग जांच और मानव समन्वयकों को एक जवाबदेह केस पासपोर्ट में जोड़ता है।',
    reportEmergency: 'आपातकाल की रिपोर्ट करें',
    requestSupplies: 'आवश्यक सामग्री का अनुरोध करें',
    trackMyCase: 'मेरा केस ट्रैक करें',
    nearbyAssistance: 'नज़दीकी सत्यापित सहायता केंद्र खोजें',
    volunteerTitle: 'स्वयंसेवक अवसर',
    campaignsTitle: 'सत्यापित अभियान का समर्थन करें',
    askPip: 'पिप सहायक से पूछें',
    pipGreeting: 'नमस्ते! मैं पिप हूँ। मैं आपकी भाषा में सहायता रिपोर्ट करने, केस स्थिति देखने या नज़दीकी मदद खोजने में आपकी मदद कर सकता हूँ।',
    signInAction: 'साइन इन',
    navCommunity: 'समुदाय',
    navOperations: 'कमांड सेंटर',
    navPassports: 'केस पासपोर्ट',
    navOrders: 'राहत आदेश',
  },
  ta: {
    tagline: 'ஒவ்வொரு தேவைக்கும் அடுத்த படி உள்ளது.',
    heroTitle: 'புகாரில் இருந்து உறுதிப்படுத்தல் வரை நம்பகமான மனிதாபிமான ஒருங்கிணைப்பு.',
    heroSubtitle:
      'SAHAYA ONE அவசரத் தகவல்கள், கிடங்கு இருப்பு, வானிலை வழிமுறைகள் மற்றும் ஒருங்கிணைப்பாளர்களை ஒரே கேஸ் பாஸ்போர்ட்டில் இணைக்கிறது.',
    reportEmergency: 'அவசரநிலையைப் புகாரளிக்கவும்',
    requestSupplies: 'அத்தியாவசியப் பொருட்களைக் கோரவும்',
    trackMyCase: 'என் வழக்கைக் கண்காணிக்கவும்',
    nearbyAssistance: 'அருகிலுள்ள சரிபார்க்கப்பட்ட உதவி மையங்கள்',
    volunteerTitle: 'தன்னார்வலர் வாய்ப்புகள்',
    campaignsTitle: 'சரிபார்க்கப்பட்ட பிரச்சாரத்திற்கு ஆதரவளிக்கவும்',
    askPip: 'பிப் உதவியாளரிடம் கேளுங்கள்',
    pipGreeting: 'வணக்கம்! நான் பிப். உங்கள் மொழியில் உதவி கோர அல்லது உங்கள் வழக்கின் நிலையை அறிய நான் உதவுவேன்.',
    signInAction: 'உள்நுழைக',
    navCommunity: 'சமூகம்',
    navOperations: 'கட்டளை மையம்',
    navPassports: 'வழக்கு பாஸ்போர்ட்',
    navOrders: 'நிவாரண ஆர்டர்கள்',
  },
  kn: {
    tagline: 'ಪ್ರತಿಯೊಂದು ಅಗತ್ಯಕ್ಕೂ ಮುಂದಿನ ಹೆಜ್ಜೆಯಿದೆ.',
    heroTitle: 'ವರದಿಯಿಂದ ದೃಢೀಕರಣದವರೆಗೆ ವಿಶ್ವಾಸಾರ್ಹ ಮಾನವೀಯ ಸಮನ್ವಯ.',
    reportEmergency: 'ತುರ್ತು ಪರಿಸ್ಥಿತಿಯನ್ನು ವರದಿ ಮಾಡಿ',
    requestSupplies: 'ಅಗತ್ಯ ಸಾಮಗ್ರಿಗಳನ್ನು ವಿನಂತಿಸಿ',
    trackMyCase: 'ನನ್ನ ಪ್ರಕರಣವನ್ನು ಟ್ರ್ಯಾಕ್ ಮಾಡಿ',
    nearbyAssistance: 'ಹತ್ತಿರದ ಪರಿಶೀಲಿಸಿದ ಸಹಾಯ ಕೇಂದ್ರಗಳು',
    volunteerTitle: 'ಸ್ವಯಂಸೇವಕ ಅವಕಾಶಗಳು',
    campaignsTitle: 'ಪರಿಶೀಲಿಸಿದ ಅಭಿಯಾನವನ್ನು ಬೆಂಬಲಿಸಿ',
    askPip: 'ಪಿಪ್ ಸಹಾಯಕರನ್ನು ಕೇಳಿ',
    pipGreeting: 'ನಮಸ್ಕಾರ! ನಾನು ಪಿಪ್. ತುರ್ತು ವರದಿ ಮಾಡಲು ಅಥವಾ ನಿಮ್ಮ ಪ್ರಕರಣದ ಸ್ಥಿತಿಯನ್ನು ಪರಿಶೀಲಿಸಲು ನಾನು ಸಹಾಯ ಮಾಡುತ್ತೇನೆ.',
  },
  ml: {
    tagline: 'ഓരോ ആവശ്യത്തിനും അടുത്തൊരു പടിയുണ്ട്.',
    heroTitle: 'റിപ്പോർട്ട് മുതൽ സ്ഥിരീകരണം വരെ വിശ്വസനീയമായ സഹായ ഏകോപനം.',
    reportEmergency: 'അടിയന്തര സാഹചര്യം അറിയിക്കുക',
    requestSupplies: 'അവശ്യസാധനങ്ങൾ അഭ്യർത്ഥിക്കുക',
    trackMyCase: 'എന്റെ കേസ് ട്രാക്ക് ചെയ്യുക',
    nearbyAssistance: 'അടുത്തുള്ള സ്ഥിരീകരിച്ച സഹായ കേന്ദ്രങ്ങൾ',
    volunteerTitle: 'സന്നദ്ധസേവന അവസരങ്ങൾ',
    campaignsTitle: 'സ്ഥിരീകരിച്ച ക്യാമ്പെയ്‌നിനെ പിന്തുണയ്ക്കുക',
    askPip: 'പിപ്പ് അസിസ്റ്റന്റിനോട് ചോദിക്കുക',
    pipGreeting: 'നമസ്കാരം! ഞാൻ പിപ്പ് ആണ്. നിങ്ങളുടെ ഭാഷയിൽ സഹായം അഭ്യർത്ഥിക്കാൻ ഞാൻ സഹായിക്കാം.',
  },
  bn: {
    tagline: 'প্রতিটি প্রয়োজনের একটি পরবর্তী পদক্ষেপ রয়েছে।',
    heroTitle: 'রিপোর্ট থেকে নিশ্চিতকরণ পর্যন্ত যাচাইকৃত মানবিক সহায়তা সমন্বয়।',
    reportEmergency: 'জরুরি অবস্থা জানান',
    requestSupplies: 'প্রয়োজনীয় সামগ্রী অনুরোধ করুন',
    trackMyCase: 'আমার কেস ট্র্যাক করুন',
    nearbyAssistance: 'নিকটস্থ যাচাইকৃত সহায়তা কেন্দ্র খুঁজুন',
    volunteerTitle: 'স্বেচ্ছাসেবক সুযোগ',
    campaignsTitle: 'যাচাইকৃত প্রচারাভিযানে সহায়তা করুন',
    askPip: 'পিপ সহকারীকে জিজ্ঞাসা করুন',
    pipGreeting: 'নমস্কার! আমি পিপ। আপনার ভাষায় জরুরি রিপোর্ট করতে বা কেসের অবস্থা জানতে আমি সাহায্য করতে পারি।',
  },
  mr: {
    tagline: 'प्रत्येक गरजेला पुढचे पाऊल असते.',
    heroTitle: 'अहवालापासून पुष्टीकरणापर्यंत सत्यापित मानवतावादी समन्वय.',
    reportEmergency: 'आणीबाणीची नोंद करा',
    requestSupplies: 'आवश्यक साहित्याची विनंती करा',
    trackMyCase: 'माझी केस ट्रॅक करा',
    nearbyAssistance: 'जवळचे सत्यापित मदत केंद्र शोधा',
    volunteerTitle: 'स्वयंसेवक संधी',
    campaignsTitle: 'सत्यापित मोहिमेला पाठिंबा द्या',
    askPip: 'पिप सहाय्यकाला विचारा',
    pipGreeting: 'नमस्कार! मी पिप आहे. तुमच्या भाषेत मदत नोंदवण्यासाठी किंवा केसची स्थिती तपासण्यासाठी मी मदत करू शकतो.',
  },
  gu: {
    tagline: 'દરેક જરૂરિયાતનું એક આગળનું પગલું હોય છે.',
    heroTitle: 'અહેવાલથી પુષ્ટિ સુધી પ્રમાણિત માનવતાવાદી સંકલન.',
    reportEmergency: 'કટોકટીની જાણ કરો',
    requestSupplies: 'જરૂરી સામગ્રીની વિનંતી કરો',
    trackMyCase: 'મારો કેસ ટ્રૅક કરો',
    nearbyAssistance: 'નજીકનું ચકાસાયેલ સહાય કેન્દ્ર શોધો',
    volunteerTitle: 'સ્વયંસેવક તકો',
    campaignsTitle: 'ચકાસાયેલ અભિયાનને સમર્થન આપો',
    askPip: 'પિપ સહાયકને પૂછો',
    pipGreeting: 'નમસ્તે! હું પિપ છું. તમારી ભાષામાં મદદ નોંધાવવા અથવા કેસની સ્થિતિ જાણવા હું મદદ કરી શકું છું.',
  },
  pa: {
    tagline: 'ਹਰ ਲੋੜ ਦਾ ਇੱਕ ਅਗਲਾ ਕਦਮ ਹੁੰਦਾ ਹੈ।',
    heroTitle: 'ਰਿਪੋਰਟ ਤੋਂ ਪੁਸ਼ਟੀ ਤੱਕ ਪ੍ਰਮਾਣਿਤ ਮਨੁੱਖੀ ਸਹਾਇਤਾ ਤਾਲਮੇਲ।',
    reportEmergency: 'ਐਮਰਜੈਂਸੀ ਦੀ ਰਿਪੋਰਟ ਕਰੋ',
    requestSupplies: 'ਜ਼ਰੂਰੀ ਸਮਾਨ ਦੀ ਬੇਨਤੀ ਕਰੋ',
    trackMyCase: 'ਮੇਰਾ ਕੇਸ ਟਰੈਕ ਕਰੋ',
    nearbyAssistance: 'ਨੇੜਲੇ ਪ੍ਰਮਾਣਿਤ ਸਹਾਇਤਾ ਕੇਂਦਰ ਲੱਭੋ',
    volunteerTitle: 'ਵਲੰਟੀਅਰ ਮੌਕੇ',
    campaignsTitle: 'ਪ੍ਰਮਾਣਿਤ ਮੁਹਿੰਮ ਦਾ ਸਮਰਥਨ ਕਰੋ',
    askPip: 'ਪਿਪ ਸਹਾਇਕ ਨੂੰ ਪੁੱਛੋ',
    pipGreeting: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ! ਮੈਂ ਪਿਪ ਹਾਂ। ਮੈਂ ਤੁਹਾਡੀ ਭਾਸ਼ਾ ਵਿੱਚ ਸਹਾਇਤਾ ਦਰਜ ਕਰਨ ਵਿੱਚ ਮਦਦ ਕਰ ਸਕਦਾ ਹਾਂ।',
  },
  or: {
    tagline: 'ପ୍ରତ୍ୟେକ ଆବଶ୍ୟକତାର ପରବର୍ତ୍ତୀ ପଦକ୍ଷେପ ଅଛି।',
    heroTitle: 'ରିପୋର୍ଟଠାରୁ ନିଶ୍ଚିତକରଣ ପର୍ଯ୍ୟନ୍ତ ଯାଞ୍ଚ ହୋଇଥିବା ମାନବୀୟ ସମନ୍ୱୟ।',
    reportEmergency: 'ଜରୁରୀକାଳୀନ ପରିସ୍ଥିତି ଜଣାନ୍ତୁ',
    requestSupplies: 'ଆବଶ୍ୟକ ସାମଗ୍ରୀ ଅନୁରୋଧ କରନ୍ତୁ',
    trackMyCase: 'ମୋ କେସ୍ ଟ୍ରାକ୍ କରନ୍ତୁ',
    nearbyAssistance: 'ନିକଟସ୍ଥ ଯାଞ୍ଚ ହୋଇଥିବା ସହାୟତା କେନ୍ଦ୍ର ଖୋଜନ୍ତୁ',
    volunteerTitle: 'ସ୍ୱେଚ୍ଛାସେବୀ ସୁଯୋଗ',
    campaignsTitle: 'ଯାଞ୍ଚ ହୋଇଥିବା ଅଭିଯାନକୁ ସମର୍ଥନ କରନ୍ତୁ',
    askPip: 'ପିପ୍ ସହାୟକଙ୍କୁ ପଚାରନ୍ତୁ',
    pipGreeting: 'ନମସ୍କାର! ମୁଁ ପିପ୍। ଆପଣଙ୍କ ଭାଷାରେ ସହାୟତା ରିପୋର୍ଟ କରିବାକୁ ମୁଁ ସାହାଯ୍ୟ କରିପାରିବି।',
  },
  ur: {
    tagline: 'ہر ضرورت کا ایک اگلا قدم ہوتا ہے۔',
    heroTitle: 'رپورٹ سے تصدیق تک مستند انسانی ہمدردی کا رابطہ۔',
    reportEmergency: 'ہنگامی صورتحال کی اطلاع دیں',
    requestSupplies: 'ضروری سامان کی درخواست کریں',
    trackMyCase: 'میرا کیس ٹریک کریں',
    nearbyAssistance: 'قریبی تصدیق شدہ امدادی مرکز تلاش کریں',
    volunteerTitle: 'رضاکارانہ مواقع',
    campaignsTitle: 'تصدیق شدہ مہم کی حمایت کریں',
    askPip: 'پپ اسسٹنٹ سے پوچھیں',
    pipGreeting: 'السلام علیکم! میں پپ ہوں۔ میں آپ کی زبان میں مدد کی درخواست دینے یا کیس دیکھنے میں مدد کر سکتا ہوں۔',
  },
};

export function t(lang: LanguageCode): TranslationBundle {
  return {
    ...EN_BUNDLE,
    ...(TRANSLATIONS[lang] ?? {}),
  };
}
