// The sentences of the guides, in three languages. {gaps} are filled with facts from the tool itself.
import type { L } from "./data";

export const W: Record<L, Record<string, string>> = {
  en: {
    home: "Home", how: "How to use {name}", set: "What you can set", ex: "Example", you: "You put in", get: "You get", good: "Good to know", ask: "Questions", all: "All {n} {cat} tools", choices: "Choices", from: "{a} to {b}",
    files1: "Drop your {kind} on the page, or press the box to choose one. You can also paste with Ctrl+V.", filesN: "Drop your {kind} on the page, or press the box to choose them. You can add many at once.", text1: "Type or paste your text into the box.", none1: "Fill in the boxes. There is no file to add.", app1: "Open the page and start. Nothing has to be installed.",
    opts: "Choose your settings: {list}.", live: "The result appears by itself and changes as you type.", run: "Press “{run}”. The work happens on your device.",
    out_text: "Copy the result, save it as a file or send it to another tool.", out_image: "Look at the picture, then save it or send it to another tool.", out_pdf: "Save the PDF, or send it to another PDF tool.", out_audio: "Listen to it, then save it.", out_files: "Save the files one by one or together.", out_app: "Your work stays on this device, and you save the result when you are ready.",
    f_types: "Works with {types}.", f_out: "Gives you {out}.", f_ai: "Uses an AI model that runs on your own device. It is downloaded once ({size}) and then works offline.", f_limit: "Kitnuvo sets no file size limit. Very large files depend on the memory of your device.", f_off: "After your first visit it also works without internet.",
    o_text: "text", o_image: "a picture", o_pdf: "a PDF", o_audio: "a sound file", o_files: "one or more files",
    q1: "Is {name} free?", a1: "Yes. There is no sign-up, no watermark and no daily limit.", q2f: "Are my files uploaded?", a2f: "No. {name} runs inside your browser, so your files never leave your device.", q2t: "Is what I type sent anywhere?", a2t: "No. {name} works inside your browser and doesn't send your text or numbers anywhere.",
    a3: "Only to the address you type. The request goes straight from your browser to that address, and Kitnuvo doesn't see it.",
    title: "{name}: free online, no sign-up", titleF: "{name}: free, files stay on your device", desc: "Free, private and works offline.", descF: "Free, no sign-up, and your files are never uploaded.",
    cTitle: "{n} free {cat} tools online | Kitnuvo", cH: "Free {cat} tools", cList: "Every {cat} tool", cDesc: "{blurb}. {n} free tools that run in your browser, such as {some}. No sign-up and no uploads.",
  },
  hi: {
    home: "होम", how: "“{name}” टूल कैसे इस्तेमाल करें", set: "आप क्या-क्या चुन सकते हैं", ex: "उदाहरण", you: "आप यह डालें", get: "आपको यह मिलेगा", good: "जानने लायक बातें", ask: "सवाल-जवाब", all: "{cat} के सभी {n} टूल", choices: "विकल्प", from: "{a} से {b}",
    files1: "अपनी {kind} फ़ाइल पेज पर छोड़ें, या बॉक्स दबाकर चुनें। Ctrl+V से चिपका भी सकते हैं।", filesN: "अपनी {kind} फ़ाइलें पेज पर छोड़ें, या बॉक्स दबाकर चुनें। एक साथ कई जोड़ सकते हैं।", text1: "बॉक्स में अपना टेक्स्ट लिखें या चिपकाएँ।", none1: "खाने भरें। कोई फ़ाइल जोड़ने की ज़रूरत नहीं।", app1: "पेज खोलें और शुरू करें। कुछ इंस्टॉल नहीं करना पड़ता।",
    opts: "अपनी सेटिंग चुनें: {list}।", live: "नतीजा अपने आप दिखता है और लिखते-लिखते बदलता रहता है।", run: "“{run}” दबाएँ। सारा काम आपके डिवाइस पर ही होता है।",
    out_text: "नतीजा कॉपी करें, फ़ाइल में सेव करें या किसी और टूल में भेजें।", out_image: "तस्वीर देखें, फिर सेव करें या किसी और टूल में भेजें।", out_pdf: "PDF सेव करें, या किसी और PDF टूल में भेजें।", out_audio: "सुनकर देखें, फिर सेव करें।", out_files: "फ़ाइलें एक-एक करके या एक साथ सेव करें।", out_app: "आपका काम इसी डिवाइस पर रहता है, और तैयार होने पर आप नतीजा सेव करते हैं।",
    f_types: "इनके साथ काम करता है: {types}।", f_out: "आपको मिलता है: {out}।", f_ai: "इसमें ऐसा AI मॉडल है जो आपके ही डिवाइस पर चलता है। यह एक बार डाउनलोड होता है ({size}), फिर ऑफ़लाइन चलता है।", f_limit: "Kitnuvo फ़ाइल के साइज़ पर कोई सीमा नहीं लगाता। बहुत बड़ी फ़ाइलें आपके डिवाइस की मेमोरी पर निर्भर करती हैं।", f_off: "पहली बार खोलने के बाद यह बिना इंटरनेट भी चलता है।",
    o_text: "टेक्स्ट", o_image: "तस्वीर", o_pdf: "PDF", o_audio: "ऑडियो फ़ाइल", o_files: "एक या ज़्यादा फ़ाइलें",
    q1: "क्या “{name}” मुफ़्त है?", a1: "हाँ। न साइन-अप, न वॉटरमार्क, न रोज़ की कोई सीमा।", q2f: "क्या मेरी फ़ाइलें अपलोड होती हैं?", a2f: "नहीं। “{name}” आपके ब्राउज़र के अंदर चलता है, इसलिए फ़ाइलें आपके डिवाइस से बाहर नहीं जातीं।", q2t: "क्या मेरा लिखा कहीं भेजा जाता है?", a2t: "नहीं। “{name}” आपके ब्राउज़र के अंदर चलता है और आपका टेक्स्ट या संख्याएँ कहीं नहीं भेजता।",
    a3: "सिर्फ़ उसी पते पर जो आप लिखते हैं। अनुरोध सीधे आपके ब्राउज़र से वहाँ जाता है, Kitnuvo उसे नहीं देखता।",
    title: "{name}: मुफ़्त, बिना साइन-अप", titleF: "{name}: मुफ़्त, फ़ाइलें आपके डिवाइस पर", desc: "मुफ़्त, निजी और ऑफ़लाइन भी चलता है।", descF: "मुफ़्त, बिना साइन-अप, और फ़ाइलें कभी अपलोड नहीं होतीं।",
    cTitle: "{cat} के {n} मुफ़्त ऑनलाइन टूल | Kitnuvo", cH: "{cat} के मुफ़्त टूल", cList: "{cat} के सभी टूल", cDesc: "{blurb}। ब्राउज़र में चलने वाले {n} मुफ़्त टूल, जैसे {some}। न साइन-अप, न अपलोड।",
  },
  ta: {
    home: "முகப்பு", how: "{name}: பயன்படுத்தும் முறை", set: "நீங்கள் தேர்ந்தெடுக்கக்கூடியவை", ex: "எடுத்துக்காட்டு", you: "நீங்கள் தருவது", get: "உங்களுக்குக் கிடைப்பது", good: "தெரிந்துகொள்ள வேண்டியவை", ask: "கேள்விகள்", all: "{cat}: எல்லா {n} கருவிகளும்", choices: "தேர்வுகள்", from: "{a} முதல் {b} வரை",
    files1: "உங்கள் {kind} கோப்பைப் பக்கத்தில் விடவும், அல்லது பெட்டியை அழுத்தித் தேர்ந்தெடுக்கவும். Ctrl+V மூலம் ஒட்டவும் செய்யலாம்.", filesN: "உங்கள் {kind} கோப்புகளைப் பக்கத்தில் விடவும், அல்லது பெட்டியை அழுத்தித் தேர்ந்தெடுக்கவும். ஒரே நேரத்தில் பலவற்றைச் சேர்க்கலாம்.", text1: "பெட்டியில் உங்கள் உரையை எழுதவும் அல்லது ஒட்டவும்.", none1: "கட்டங்களை நிரப்பவும். கோப்பு எதுவும் தேவையில்லை.", app1: "பக்கத்தைத் திறந்து தொடங்கவும். எதையும் நிறுவ வேண்டியதில்லை.",
    opts: "உங்கள் அமைப்புகளைத் தேர்ந்தெடுக்கவும்: {list}.", live: "முடிவு தானாகவே தோன்றும்; நீங்கள் எழுத எழுத மாறும்.", run: "“{run}” அழுத்தவும். வேலை முழுவதும் உங்கள் சாதனத்திலேயே நடக்கும்.",
    out_text: "முடிவை நகலெடுக்கவும், கோப்பாகச் சேமிக்கவும் அல்லது வேறு கருவிக்கு அனுப்பவும்.", out_image: "படத்தைப் பார்த்து, சேமிக்கவும் அல்லது வேறு கருவிக்கு அனுப்பவும்.", out_pdf: "PDF-ஐச் சேமிக்கவும், அல்லது வேறு PDF கருவிக்கு அனுப்பவும்.", out_audio: "கேட்டுப் பார்த்து, பிறகு சேமிக்கவும்.", out_files: "கோப்புகளை ஒவ்வொன்றாகவோ ஒன்றாகவோ சேமிக்கவும்.", out_app: "உங்கள் வேலை இந்தச் சாதனத்திலேயே இருக்கும்; தயாரானதும் முடிவைச் சேமிக்கலாம்.",
    f_types: "இவற்றுடன் இயங்கும்: {types}.", f_out: "உங்களுக்குக் கிடைப்பது: {out}.", f_ai: "இது உங்கள் சாதனத்திலேயே இயங்கும் AI மாதிரியைப் பயன்படுத்துகிறது. ஒருமுறை பதிவிறங்கும் ({size}), பிறகு இணையம் இல்லாமலும் இயங்கும்.", f_limit: "கோப்பின் அளவுக்கு Kitnuvo வரம்பு வைப்பதில்லை. மிகப் பெரிய கோப்புகள் உங்கள் சாதனத்தின் நினைவகத்தைப் பொறுத்தவை.", f_off: "முதல் முறை திறந்த பிறகு இணையம் இல்லாமலும் இயங்கும்.",
    o_text: "உரை", o_image: "படம்", o_pdf: "PDF", o_audio: "ஒலிக் கோப்பு", o_files: "ஒன்று அல்லது அதற்கு மேற்பட்ட கோப்புகள்",
    q1: "“{name}” இலவசமா?", a1: "ஆம். பதிவு செய்ய வேண்டாம், வாட்டர்மார்க் இல்லை, தினசரி வரம்பும் இல்லை.", q2f: "என் கோப்புகள் பதிவேற்றப்படுமா?", a2f: "இல்லை. “{name}” உங்கள் உலாவிக்குள்ளேயே இயங்குகிறது, அதனால் கோப்புகள் உங்கள் சாதனத்தை விட்டு வெளியேறாது.", q2t: "நான் எழுதுவது எங்காவது அனுப்பப்படுமா?", a2t: "இல்லை. “{name}” உங்கள் உலாவிக்குள் இயங்குகிறது; உங்கள் உரையையோ எண்களையோ எங்கும் அனுப்பாது.",
    a3: "நீங்கள் எழுதும் முகவரிக்கு மட்டும். கோரிக்கை உங்கள் உலாவியிலிருந்து நேராக அங்கே செல்லும்; Kitnuvo அதைப் பார்க்காது.",
    title: "{name}: இலவசம், பதிவு தேவையில்லை", titleF: "{name}: இலவசம், கோப்புகள் உங்கள் சாதனத்திலேயே", desc: "இலவசம், தனிப்பட்டது, இணையம் இல்லாமலும் இயங்கும்.", descF: "இலவசம், பதிவு தேவையில்லை, கோப்புகள் பதிவேற்றப்படுவதில்லை.",
    cTitle: "{cat}: {n} இலவச ஆன்லைன் கருவிகள் | Kitnuvo", cH: "{cat}: இலவசக் கருவிகள்", cList: "{cat}: எல்லாக் கருவிகளும்", cDesc: "{blurb}. உலாவியில் இயங்கும் {n} இலவசக் கருவிகள், எடுத்துக்காட்டாக {some}. பதிவும் பதிவேற்றமும் இல்லை.",
  },
};
export const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));
