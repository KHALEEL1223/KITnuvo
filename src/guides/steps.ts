// The steps for tools with a screen of their own, in English => Hindi => Tamil.
// "@" names the tools the lines are for. "* [Name]: text" is a feature. [Name] is a button, shown in the page's language. "$name" brings in shared lines.
const TEXT = `
@_start
Find a tool. Press [Search or ask…] in the side menu, or pick a section under [Tools].=>टूल ढूँढें। साइड मेन्यू में [Search or ask…] दबाएँ, या [Tools] के नीचे कोई सेक्शन चुनें।=>கருவியைத் தேடுங்கள். பக்கப் பட்டியில் [Search or ask…] அழுத்தவும், அல்லது [Tools] கீழ் ஒரு பிரிவைத் தேர்ந்தெடுக்கவும்.
Add your file or text. Drop it on the page, press the box to choose it, or paste with Ctrl+V.=>अपनी फ़ाइल या टेक्स्ट डालें। पेज पर छोड़ें, बॉक्स दबाकर चुनें, या Ctrl+V से चिपकाएँ।=>கோப்பையோ உரையையோ சேர்க்கவும். பக்கத்தில் விடவும், பெட்டியை அழுத்தித் தேர்ந்தெடுக்கவும், அல்லது Ctrl+V மூலம் ஒட்டவும்.
Set the options if you want to. The tool is ready to use without changing them.=>चाहें तो विकल्प बदलें। बिना बदले भी टूल काम करता है।=>விரும்பினால் விருப்பங்களை மாற்றவும். மாற்றாமலும் கருவி வேலை செய்யும்.
Press [Run], or Ctrl+Enter. Many tools show the result while you type.=>[Run] या Ctrl+Enter दबाएँ। कई टूल लिखते-लिखते ही नतीजा दिखा देते हैं।=>[Run] அல்லது Ctrl+Enter அழுத்தவும். பல கருவிகள் நீங்கள் எழுதும்போதே முடிவைக் காட்டும்.
Save the result, copy it, or send it to another tool.=>नतीजा सेव करें, कॉपी करें या किसी और टूल में भेजें।=>முடிவைச் சேமிக்கவும், நகலெடுக்கவும் அல்லது வேறு கருவிக்கு அனுப்பவும்.
@_more
* [File shelf]: Keep files at hand and use them in any tool. Press F to open it.=>फ़ाइलें पास रखें और किसी भी टूल में लगाएँ। खोलने के लिए F दबाएँ।=>கோப்புகளைக் கையருகே வைத்து எந்தக் கருவியிலும் பயன்படுத்துங்கள். திறக்க F அழுத்தவும்.
* [Dashboard]: Press [Edit] on your dashboard to add, move and resize widgets. It is saved on this device.=>अपने डैशबोर्ड पर [Edit] दबाकर विजेट जोड़ें, खिसकाएँ और उनका आकार बदलें। यह इसी डिवाइस पर सेव रहता है।=>உங்கள் டாஷ்போர்டில் [Edit] அழுத்தி விட்ஜெட்களைச் சேர்க்கவும், நகர்த்தவும், அளவை மாற்றவும். இது இந்தச் சாதனத்தில் சேமிக்கப்படும்.
* [Settings]: Choose a theme, colours and text size, and switch between light and dark. D also switches.=>थीम, रंग और अक्षरों का आकार चुनें, और हल्का या गहरा रूप बदलें। D से भी बदलता है।=>தீம், நிறங்கள், எழுத்தளவைத் தேர்ந்தெடுக்கவும்; வெளிர், இருண்ட தோற்றத்தை மாற்றவும். D அழுத்தினாலும் மாறும்.
* [Language]: Pick English, Hindi or Tamil at the bottom of the side menu.=>साइड मेन्यू में सबसे नीचे अंग्रेज़ी, हिन्दी या तमिल चुनें।=>பக்கப் பட்டியின் கீழே ஆங்கிலம், இந்தி அல்லது தமிழைத் தேர்ந்தெடுக்கவும்.
* [Install]: Press [Install] in the side menu to open Kitnuvo like an app.=>Kitnuvo को ऐप की तरह खोलने के लिए साइड मेन्यू में [Install] दबाएँ।=>Kitnuvo-வைச் செயலி போலத் திறக்க, பக்கப் பட்டியில் [Install] அழுத்தவும்.
* [Offline and private]: After the first visit most tools work without internet. Your files stay on this device. AI tools download their model once.=>पहली बार खोलने के बाद ज़्यादातर टूल इंटरनेट के बिना चलते हैं। आपकी फ़ाइलें इसी डिवाइस पर रहती हैं। AI टूल अपना मॉडल एक बार डाउनलोड करते हैं।=>முதல் முறை திறந்த பிறகு பெரும்பாலான கருவிகள் இணையமின்றி இயங்கும். உங்கள் கோப்புகள் இந்தச் சாதனத்திலேயே இருக்கும். AI கருவிகள் தங்கள் மாடலை ஒருமுறை பதிவிறக்கும்.
* [Keyboard shortcuts]: Ctrl K searches, Ctrl Enter runs, A opens the Kit Assistant, F opens the shelf. Press ? to see them all.=>Ctrl K से खोजें, Ctrl Enter से चलाएँ, A से Kit Assistant और F से शेल्फ़ खोलें। सभी देखने के लिए ? दबाएँ।=>Ctrl K தேடும், Ctrl Enter இயக்கும், A Kit Assistant-ஐயும் F அலமாரியையும் திறக்கும். எல்லாவற்றையும் பார்க்க ? அழுத்தவும்.
@assistant
Open [Kit Assistant] from the side menu, or press A on any page.=>साइड मेन्यू से [Kit Assistant] खोलें, या किसी भी पेज पर A दबाएँ।=>பக்கப் பட்டியில் [Kit Assistant] திறக்கவும், அல்லது எந்தப் பக்கத்திலும் A அழுத்தவும்.
Press [Add files] or drop your files there, then write what you need, such as “make this PDF smaller”.=>[Add files] दबाएँ या फ़ाइलें वहाँ छोड़ें, फिर लिखें कि क्या चाहिए, जैसे “इस PDF को छोटा करो”।=>[Add files] அழுத்தவும் அல்லது கோப்புகளை அங்கே விடவும்; பிறகு தேவையை எழுதவும், உதாரணமாக “இந்த PDF-ஐச் சிறிதாக்கு”.
It picks the tools and shows each step while it works.=>यह टूल खुद चुनता है और काम करते हुए हर कदम दिखाता है।=>அது கருவிகளைத் தேர்ந்தெடுத்து, வேலை செய்யும்போது ஒவ்வொரு படியையும் காட்டும்.
Download the result, or drag it into a tool or onto the shelf.=>नतीजा डाउनलोड करें, या उसे किसी टूल या शेल्फ़ पर खींच लें।=>முடிவைப் பதிவிறக்கவும், அல்லது ஒரு கருவிக்கோ அலமாரிக்கோ இழுக்கவும்.
* [Settings]: Change a step and run it again.=>कोई कदम बदलें और उसे दोबारा चलाएँ।=>ஒரு படியை மாற்றி மீண்டும் இயக்கவும்.
* [Save as automation]: Keep the same steps for next time.=>यही कदम अगली बार के लिए रख लें।=>அதே படிகளை அடுத்த முறைக்கு வைத்துக்கொள்ளவும்.
* [Use it on many files]: Do the same job on a whole group of files.=>वही काम बहुत सारी फ़ाइलों पर एक साथ करें।=>அதே வேலையைப் பல கோப்புகளில் ஒரே நேரத்தில் செய்யவும்.
* [New chat]: Start again with a clean page.=>खाली पेज से फिर शुरू करें।=>புதிய பக்கத்தில் மீண்டும் தொடங்கவும்.
@automations
Open [Automations] and choose one that is ready to use, or press [New automation].=>[Automations] खोलें और कोई तैयार ऑटोमेशन चुनें, या [New automation] दबाएँ।=>[Automations] திறந்து தயாராக உள்ள ஒன்றைத் தேர்ந்தெடுக்கவும், அல்லது [New automation] அழுத்தவும்.
Press [Start with the first step], then add more tools below it. Each step uses the result of the one before.=>[Start with the first step] दबाएँ, फिर नीचे और टूल जोड़ें। हर कदम पिछले कदम के नतीजे पर काम करता है।=>[Start with the first step] அழுத்தி, கீழே மேலும் கருவிகளைச் சேர்க்கவும். ஒவ்வொரு படியும் முந்தைய படியின் முடிவைப் பயன்படுத்தும்.
Press [Choose files] or [Choose a folder].=>[Choose files] या [Choose a folder] दबाएँ।=>[Choose files] அல்லது [Choose a folder] அழுத்தவும்.
Press [Try one first] to check one file, then run them all.=>एक फ़ाइल जाँचने के लिए [Try one first] दबाएँ, फिर सभी चलाएँ।=>ஒரு கோப்பைச் சரிபார்க்க [Try one first] அழுத்தவும்; பிறகு எல்லாவற்றையும் இயக்கவும்.
* [How to run it]: One file at a time, folder by folder, or all together.=>एक-एक फ़ाइल, फ़ोल्डर के हिसाब से, या सब एक साथ।=>ஒவ்வொரு கோப்பாக, கோப்புறை வாரியாக, அல்லது எல்லாம் ஒன்றாக.
* [Names for the results]: Choose how the finished files are named.=>तैयार फ़ाइलों के नाम कैसे हों, यह चुनें।=>முடிந்த கோப்புகளுக்கு எப்படிப் பெயரிடுவது என்று தேர்ந்தெடுக்கவும்.
* [Pause]: Stop for a moment and go on later.=>थोड़ी देर रोकें और बाद में आगे बढ़ें।=>சிறிது நேரம் நிறுத்தி, பின்னர் தொடரவும்.
* [Save as a file]: Give your automation to someone else. They open it with [Import].=>अपना ऑटोमेशन किसी और को दें। वे उसे [Import] से खोलेंगे।=>உங்கள் தானியக்கத்தை வேறொருவருக்குக் கொடுக்கவும். அவர்கள் [Import] மூலம் திறப்பார்கள்.
@workspace
Open [Workspace] from the side menu.=>साइड मेन्यू से [Workspace] खोलें।=>பக்கப் பட்டியில் [Workspace] திறக்கவும்.
Press [Open a tool] and choose one. Do it again to add more tools as tabs.=>[Open a tool] दबाकर टूल चुनें। और टूल टैब में जोड़ने के लिए यही दोहराएँ।=>[Open a tool] அழுத்தி ஒன்றைத் தேர்ந்தெடுக்கவும். மேலும் கருவிகளைத் தாவல்களாகச் சேர்க்க மீண்டும் செய்யவும்.
Press [Layout] to see tools side by side.=>टूल साथ-साथ देखने के लिए [Layout] दबाएँ।=>கருவிகளைப் பக்கம் பக்கமாகப் பார்க்க [Layout] அழுத்தவும்.
* [Shelf]: Drag files from the shelf into any open tool.=>शेल्फ़ से फ़ाइलें किसी भी खुले टूल में खींचें।=>அலமாரியிலிருந்து கோப்புகளைத் திறந்துள்ள எந்தக் கருவிக்கும் இழுக்கவும்.
* [Tab name]: Give a tab your own name.=>टैब को अपना नाम दें।=>தாவலுக்கு உங்கள் சொந்தப் பெயரைக் கொடுக்கவும்.
* [Close all tools]: Clear the workspace. You can undo it.=>वर्कस्पेस खाली करें। इसे वापस भी ला सकते हैं।=>பணியிடத்தைக் காலி செய்யவும். இதை மீட்டெடுக்கவும் முடியும்.
@studio
Choose a template or a size to start a design.=>डिज़ाइन शुरू करने के लिए टेम्पलेट या आकार चुनें।=>வடிவமைப்பைத் தொடங்க ஒரு வார்ப்புருவையோ அளவையோ தேர்ந்தெடுக்கவும்.
Add words, photos and shapes from the panel. Click anything on the page to change it, and drag to move it.=>पैनल से शब्द, फ़ोटो और आकृतियाँ जोड़ें। बदलने के लिए किसी भी चीज़ पर क्लिक करें, और खिसकाने के लिए खींचें।=>பலகத்திலிருந்து சொற்கள், படங்கள், வடிவங்களைச் சேர்க்கவும். மாற்ற அதைக் கிளிக் செய்யவும்; நகர்த்த இழுக்கவும்.
Press [Export], choose the file type and size, then press [Save].=>[Export] दबाएँ, फ़ाइल का प्रकार और आकार चुनें, फिर [Save] दबाएँ।=>[Export] அழுத்தி, கோப்பு வகையையும் அளவையும் தேர்ந்தெடுத்து, [Save] அழுத்தவும்.
* [Templates]: Search ready designs and put in your own words.=>तैयार डिज़ाइन खोजें और अपने शब्द डालें।=>தயார் வடிவமைப்புகளைத் தேடி உங்கள் சொற்களை இடவும்.
* [Text]: Headings, styled words and ready-made font pairs.=>शीर्षक, सजे हुए शब्द और फ़ॉन्ट की तैयार जोड़ियाँ।=>தலைப்புகள், அலங்காரச் சொற்கள், தயார் எழுத்துரு இணைகள்.
* [Elements]: Shapes, icons, lines and stickers.=>आकृतियाँ, आइकन, रेखाएँ और स्टिकर।=>வடிவங்கள், சின்னங்கள், கோடுகள், ஸ்டிக்கர்கள்.
* [Brand]: Keep your colours, fonts and logo, then use them on any design.=>अपने रंग, फ़ॉन्ट और लोगो रखें और किसी भी डिज़ाइन में लगाएँ।=>உங்கள் நிறங்கள், எழுத்துருக்கள், லோகோவை வைத்து எந்த வடிவமைப்பிலும் பயன்படுத்தவும்.
* [Layers]: See everything on the page and change what is in front.=>पेज की हर चीज़ देखें और बदलें कि कौन-सी आगे रहे।=>பக்கத்தில் உள்ள அனைத்தையும் பார்த்து, எது முன்னால் என்பதை மாற்றவும்.
* [Change size]: Make a copy of the design for another place, such as a story.=>डिज़ाइन की दूसरी जगह के लिए कॉपी बनाएँ, जैसे स्टोरी।=>வேறு இடத்துக்கு, உதாரணமாக ஸ்டோரிக்கு, வடிவமைப்பின் நகலை உருவாக்கவும்.
* [Make it move]: Open a copy as a video with animations.=>कॉपी को ऐनिमेशन वाले वीडियो की तरह खोलें।=>நகலை அசைவூட்டங்களுடன் வீடியோவாகத் திறக்கவும்.
@whiteboard
Press [New board], or open one you made before.=>[New board] दबाएँ, या पहले बनाया बोर्ड खोलें।=>[New board] அழுத்தவும், அல்லது முன்பு செய்த பலகையைத் திறக்கவும்.
Choose a sticky note, shape, pen or text, then press on the board to place it.=>स्टिकी नोट, आकृति, पेन या टेक्स्ट चुनें, फिर बोर्ड पर दबाकर रखें।=>ஒட்டுக்குறிப்பு, வடிவம், பேனா அல்லது உரையைத் தேர்ந்தெடுத்து, பலகையில் அழுத்தி வைக்கவும்.
Choose [Arrow] and drag from one shape to another. It stays joined when you move them.=>[Arrow] चुनें और एक आकृति से दूसरी तक खींचें। आकृतियाँ खिसकाने पर भी तीर जुड़ा रहता है।=>[Arrow] தேர்ந்தெடுத்து ஒரு வடிவத்திலிருந்து மற்றொன்றுக்கு இழுக்கவும். நகர்த்தினாலும் இணைப்பு நீடிக்கும்.
Press [Save] to keep it as a picture, SVG, PDF or board file.=>तस्वीर, SVG, PDF या बोर्ड फ़ाइल के रूप में रखने के लिए [Save] दबाएँ।=>படம், SVG, PDF அல்லது பலகைக் கோப்பாக வைக்க [Save] அழுத்தவும்.
* [Add a layout]: Put a ready-made layout beside what you have.=>जो बना है उसके बगल में तैयार लेआउट रखें।=>இருப்பதன் அருகே ஒரு தயார் அமைப்பை வைக்கவும்.
* [Frame]: Hold things together. Each frame can be a PDF page.=>चीज़ों को साथ रखें। हर फ़्रेम एक PDF पेज बन सकता है।=>பொருள்களைச் சேர்த்து வைக்கவும். ஒவ்வொரு சட்டமும் ஒரு PDF பக்கமாகலாம்.
* [Tidy the mind map]: Space the branches neatly.=>शाखाओं को सलीके से फैलाएँ।=>கிளைகளை ஒழுங்காக அமைக்கவும்.
* [Line up]: Straighten what you chose, or put it in neat rows.=>चुनी हुई चीज़ें सीधी करें या पंक्तियों में रखें।=>தேர்ந்தெடுத்தவற்றை நேராக்கவும் அல்லது வரிசைகளில் வைக்கவும்.
* [Board look]: Change the paper colour and pattern.=>काग़ज़ का रंग और पैटर्न बदलें।=>தாளின் நிறத்தையும் வடிவத்தையும் மாற்றவும்.
@video-editor
Add your clips, photos or music in [Media].=>[Media] में अपने क्लिप, फ़ोटो या संगीत जोड़ें।=>[Media] பகுதியில் கிளிப்கள், படங்கள் அல்லது இசையைச் சேர்க்கவும்.
Drag clips on the timeline into order. Move the playhead and press S to cut.=>टाइमलाइन पर क्लिप खींचकर क्रम में रखें। काटने के लिए प्लेहेड ले जाएँ और S दबाएँ।=>காலவரிசையில் கிளிப்களை இழுத்து வரிசைப்படுத்தவும். வெட்ட, பிளேஹெட்டை நகர்த்தி S அழுத்தவும்.
Add titles, transitions, sound and captions. Click anything to see its settings.=>शीर्षक, ट्रांज़िशन, आवाज़ और कैप्शन जोड़ें। सेटिंग देखने के लिए किसी भी चीज़ पर क्लिक करें।=>தலைப்புகள், மாற்றங்கள், ஒலி, வசனங்களைச் சேர்க்கவும். அமைப்புகளைப் பார்க்க எதையும் கிளிக் செய்யவும்.
Press [Export] and choose [MP4 video], [GIF] or [Sound only]. Keep the tab open until it is done.=>[Export] दबाएँ और [MP4 video], [GIF] या [Sound only] चुनें। पूरा होने तक टैब खुला रखें।=>[Export] அழுத்தி [MP4 video], [GIF] அல்லது [Sound only] தேர்ந்தெடுக்கவும். முடியும் வரை தாவலைத் திறந்து வைக்கவும்.
* [Speed]: Make a clip slower or faster.=>क्लिप को धीमा या तेज़ करें।=>கிளிப்பை மெதுவாகவோ வேகமாகவோ ஆக்கவும்.
* [Camera movement]: Zoom or pan slowly over a photo or clip.=>फ़ोटो या क्लिप पर धीरे-धीरे ज़ूम या पैन करें।=>படம் அல்லது கிளிப்பின் மேல் மெதுவாகப் பெரிதாக்கவும் அல்லது நகரவும்.
* [Filters]: Change the look, light and colour.=>रूप, रोशनी और रंग बदलें।=>தோற்றம், ஒளி, நிறத்தை மாற்றவும்.
* [Transition into]: Choose how one clip changes into the next.=>चुनें कि एक क्लिप से दूसरा कैसे आए।=>ஒரு கிளிப் அடுத்ததாக எப்படி மாறும் என்று தேர்ந்தெடுக்கவும்.
* [Captions]: Make captions from speech, style them, or open an SRT file.=>बोली से कैप्शन बनाएँ, सजाएँ, या SRT फ़ाइल खोलें।=>பேச்சிலிருந்து வசனங்கள் உருவாக்கவும், அலங்கரிக்கவும், அல்லது SRT கோப்பைத் திறக்கவும்.
* [Quieter while someone speaks]: The music drops by itself during speech.=>बोलते समय संगीत खुद धीमा हो जाता है।=>பேசும்போது இசை தானாகவே குறையும்.
* [Change shape]: Switch between wide, tall and square.=>चौड़ा, लंबा या चौकोर चुनें।=>அகலம், உயரம், சதுரம் என மாற்றவும்.
@photo-editor
Open a photo, or press [Try a sample].=>फ़ोटो खोलें, या [Try a sample] दबाएँ।=>ஒரு படத்தைத் திறக்கவும், அல்லது [Try a sample] அழுத்தவும்.
Choose a job, such as [Looks], [Adjust], [Crop] or [Text], and change its settings.=>कोई काम चुनें, जैसे [Looks], [Adjust], [Crop] या [Text], और उसकी सेटिंग बदलें।=>[Looks], [Adjust], [Crop] அல்லது [Text] போன்ற ஒரு வேலையைத் தேர்ந்தெடுத்து, அதன் அமைப்புகளை மாற்றவும்.
Hold the compare button to see the original. Undo goes back one step.=>मूल फ़ोटो देखने के लिए तुलना वाला बटन दबाए रखें। Undo एक कदम पीछे ले जाता है।=>அசலைப் பார்க்க ஒப்பிடும் பொத்தானை அழுத்திப் பிடிக்கவும். Undo ஒரு படி பின்னால் செல்லும்.
Press [Save] and choose the file type and size.=>[Save] दबाएँ और फ़ाइल का प्रकार और आकार चुनें।=>[Save] அழுத்தி, கோப்பு வகையையும் அளவையும் தேர்ந்தெடுக்கவும்.
* [Adjust]: Sliders for light and colour.=>रोशनी और रंग के स्लाइडर।=>ஒளி, நிறத்துக்கான ஸ்லைடர்கள்.
* [Crop]: Choose a shape and straighten a tilted photo.=>आकार चुनें और टेढ़ी फ़ोटो सीधी करें।=>வடிவத்தைத் தேர்ந்தெடுத்து, சாய்ந்த படத்தை நேராக்கவும்.
* [Erase]: Paint over something to remove it.=>किसी चीज़ को हटाने के लिए उस पर ब्रश चलाएँ।=>ஒன்றை நீக்க அதன் மேல் தூரிகையால் வரையவும்.
* [Cut out]: Remove the background and put in a colour or your own picture.=>बैकग्राउंड हटाएँ और रंग या अपनी तस्वीर लगाएँ।=>பின்னணியை நீக்கி, நிறத்தையோ சொந்தப் படத்தையோ வைக்கவும்.
* [Hide]: Blur, pixelate or cover private details.=>निजी जानकारी धुंधली करें, पिक्सेल करें या ढकें।=>தனிப்பட்ட விவரங்களை மங்கலாக்கவும், பிக்சலாக்கவும் அல்லது மறைக்கவும்.
* [Frame]: Add a border, round corners, or an instant-photo or film-strip frame.=>किनारा, गोल कोने, इंस्टेंट फ़ोटो या फ़िल्म पट्टी का फ़्रेम लगाएँ।=>ஓரம், வட்ட மூலைகள், உடனடிப் படம் அல்லது படச்சுருள் சட்டம் சேர்க்கவும்.
@pdf-studio
Open your PDF. It stays on this device.=>अपना PDF खोलें। यह इसी डिवाइस पर रहता है।=>உங்கள் PDF-ஐத் திறக்கவும். அது இந்தச் சாதனத்திலேயே இருக்கும்.
Choose a job at the top: [Edit text], [Add], [Mark up], [Sign], [Forms] or [Hide].=>ऊपर काम चुनें: [Edit text], [Add], [Mark up], [Sign], [Forms] या [Hide]।=>மேலே ஒரு வேலையைத் தேர்ந்தெடுக்கவும்: [Edit text], [Add], [Mark up], [Sign], [Forms] அல்லது [Hide].
Click on the page to make the change. Undo takes back a mistake.=>बदलाव के लिए पेज पर क्लिक करें। ग़लती हो तो Undo से वापस लें।=>மாற்றம் செய்யப் பக்கத்தில் கிளிக் செய்யவும். தவறை Undo மீட்கும்.
Press [Save] to get the new PDF. Your own file is not changed.=>नया PDF पाने के लिए [Save] दबाएँ। आपकी अपनी फ़ाइल नहीं बदलती।=>புதிய PDF பெற [Save] அழுத்தவும். உங்கள் சொந்தக் கோப்பு மாறாது.
* [Pages]: Move, turn, copy, delete or split pages, or add another file.=>पेज खिसकाएँ, घुमाएँ, कॉपी करें, मिटाएँ या बाँटें, या दूसरी फ़ाइल जोड़ें।=>பக்கங்களை நகர்த்தவும், திருப்பவும், நகலெடுக்கவும், நீக்கவும், பிரிக்கவும், அல்லது வேறு கோப்பைச் சேர்க்கவும்.
* [Edit text]: Change words that are already on the page.=>पेज पर पहले से लिखे शब्द बदलें।=>பக்கத்தில் ஏற்கெனவே உள்ள சொற்களை மாற்றவும்.
* [Forms]: Fill in a form, make new boxes, or lock the answers.=>फ़ॉर्म भरें, नए खाने बनाएँ, या जवाब लॉक करें।=>படிவத்தை நிரப்பவும், புதிய பெட்டிகள் உருவாக்கவும், அல்லது பதில்களைப் பூட்டவும்.
* [Sign]: Add your signature and today's date.=>अपने हस्ताक्षर और आज की तारीख़ जोड़ें।=>உங்கள் கையொப்பத்தையும் இன்றைய தேதியையும் சேர்க்கவும்.
* [Hide]: Really take out private words, not only cover them.=>निजी शब्द सिर्फ़ ढकें नहीं, सच में निकाल दें।=>தனிப்பட்ட சொற்களை மறைப்பது மட்டுமல்ல, உண்மையிலேயே நீக்கவும்.
* [Find]: Find words, and replace or hide all of them at once.=>शब्द ढूँढें, और सबको एक साथ बदलें या छिपाएँ।=>சொற்களைத் தேடி, எல்லாவற்றையும் ஒரேயடியாக மாற்றவும் அல்லது மறைக்கவும்.
@spreadsheet-studio
Press [Open a file] or [New sheet], or start from a ready-made sheet.=>[Open a file] या [New sheet] दबाएँ, या तैयार शीट से शुरू करें।=>[Open a file] அல்லது [New sheet] அழுத்தவும், அல்லது தயார் தாளிலிருந்து தொடங்கவும்.
Click a cell and type. Start with = to write a formula, such as =SUM(A1:A5).=>सेल पर क्लिक करके लिखें। फ़ॉर्मूला = से शुरू करें, जैसे =SUM(A1:A5)।=>கலத்தைக் கிளிக் செய்து எழுதவும். சூத்திரத்தை = கொண்டு தொடங்கவும், உதாரணமாக =SUM(A1:A5).
Choose cells, then sort, filter, colour or chart them from the buttons at the top.=>सेल चुनें, फिर ऊपर के बटनों से क्रम दें, छाँटें, रंगें या चार्ट बनाएँ।=>கலங்களைத் தேர்ந்தெடுத்து, மேலுள்ள பொத்தான்களால் வரிசைப்படுத்தவும், வடிகட்டவும், நிறமிடவும் அல்லது விளக்கப்படம் ஆக்கவும்.
Press [Save as] and choose Excel, CSV or PDF.=>[Save as] दबाएँ और Excel, CSV या PDF चुनें।=>[Save as] அழுத்தி Excel, CSV அல்லது PDF தேர்ந்தெடுக்கவும்.
* [Quick totals]: Add up, average or count without writing a formula.=>फ़ॉर्मूला लिखे बिना जोड़, औसत या गिनती पाएँ।=>சூத்திரம் எழுதாமல் கூட்டல், சராசரி அல்லது எண்ணிக்கை பெறவும்.
* [Chart]: Columns, bars, lines, area, dots or a ring.=>कॉलम, बार, लाइन, एरिया, डॉट या रिंग।=>நெடுவரிசை, பட்டை, கோடு, பரப்பு, புள்ளி அல்லது வளையம்.
* [Summary table]: Group rows and work out a total for each group.=>पंक्तियों के समूह बनाएँ और हर समूह का जोड़ पाएँ।=>வரிசைகளைக் குழுக்களாக்கி, ஒவ்வொரு குழுவுக்கும் மொத்தம் கணக்கிடவும்.
* [Colour rules]: Colour cells by what is in them.=>सेल में जो है उसके हिसाब से रंग दें।=>கலத்தில் உள்ளதற்கேற்ப நிறமிடவும்.
* [Drop-down list]: Let people choose from a list in a cell.=>सेल में सूची से चुनने दें।=>கலத்தில் பட்டியலிலிருந்து தேர்ந்தெடுக்க விடவும்.
* [Find and replace]: Press Ctrl+F. It can search every sheet.=>Ctrl+F दबाएँ। यह हर शीट में खोज सकता है।=>Ctrl+F அழுத்தவும். எல்லாத் தாள்களிலும் தேடும்.
@study-room
Press [Paste notes] or [Add a file], and choose a subject.=>[Paste notes] या [Add a file] दबाएँ और विषय चुनें।=>[Paste notes] அல்லது [Add a file] அழுத்தி, பாடத்தைத் தேர்ந்தெடுக்கவும்.
Check the words, then make the cards. Remove or change any card you don't like.=>शब्द जाँचें, फिर कार्ड बनाएँ। जो कार्ड पसंद न हो उसे हटाएँ या बदलें।=>சொற்களைச் சரிபார்த்து அட்டைகளை உருவாக்கவும். பிடிக்காத அட்டையை நீக்கவும் அல்லது மாற்றவும்.
Press [Start learning]. Space shows the answer, and 1 to 4 says how well you knew it.=>[Start learning] दबाएँ। Space जवाब दिखाता है, और 1 से 4 बताते हैं कि कितना याद था।=>[Start learning] அழுத்தவும். Space விடையைக் காட்டும்; 1 முதல் 4 வரை எவ்வளவு தெரிந்தது என்று சொல்லும்.
Come back each day. Cards you find hard return sooner.=>हर दिन आएँ। मुश्किल कार्ड जल्दी लौटते हैं।=>தினமும் வாருங்கள். கடினமான அட்டைகள் விரைவில் திரும்பும்.
* [Quiz]: Choose the answer, type a word, or write a short answer.=>जवाब चुनें, शब्द लिखें, या छोटा उत्तर लिखें।=>விடையைத் தேர்ந்தெடுக்கவும், சொல்லை எழுதவும், அல்லது குறுவிடை எழுதவும்.
* [Summary]: See the main lines of your notes.=>अपने नोट्स की मुख्य बातें देखें।=>உங்கள் குறிப்புகளின் முக்கிய வரிகளைப் பார்க்கவும்.
* [Exam dates]: Get a day-by-day plan for every exam.=>हर परीक्षा के लिए दिन-ब-दिन योजना पाएँ।=>ஒவ்வொரு தேர்வுக்கும் நாள்வாரித் திட்டம் பெறவும்.
* [Focus]: A timer for study and breaks.=>पढ़ाई और ब्रेक का टाइमर।=>படிப்புக்கும் இடைவேளைக்குமான டைமர்.
* [Full backup, with notes and progress]: Save everything to move it to another device.=>दूसरे डिवाइस पर ले जाने के लिए सब कुछ सेव करें।=>வேறு சாதனத்துக்கு மாற்ற எல்லாவற்றையும் சேமிக்கவும்.
@voice-studio
Write what the voice should say. Press [Add a line] for each new part.=>लिखें कि आवाज़ क्या बोले। हर नए हिस्से के लिए [Add a line] दबाएँ।=>குரல் சொல்ல வேண்டியதை எழுதவும். ஒவ்வொரு புதிய பகுதிக்கும் [Add a line] அழுத்தவும்.
Pick a voice for each line, and set its [Speed] and [Pause after].=>हर लाइन के लिए आवाज़ चुनें, और [Speed] और [Pause after] तय करें।=>ஒவ்வொரு வரிக்கும் குரலைத் தேர்ந்தெடுத்து, [Speed], [Pause after] அமைக்கவும்.
Listen, then press [Export] and choose MP3, WAV, M4A or subtitles.=>सुनें, फिर [Export] दबाएँ और MP3, WAV, M4A या सबटाइटल चुनें।=>கேட்டுப் பார்த்து, [Export] அழுத்தி MP3, WAV, M4A அல்லது வசனவரிகளைத் தேர்ந்தெடுக்கவும்.
* [Voices]: Search by name, accent, or women and men.=>नाम, उच्चारण, या महिला और पुरुष से खोजें।=>பெயர், உச்சரிப்பு, அல்லது பெண், ஆண் வாரியாகத் தேடவும்.
* [Duplicate line]: Copy a line to try it in another voice.=>दूसरी आवाज़ में आज़माने के लिए लाइन कॉपी करें।=>வேறு குரலில் முயல வரியை நகலெடுக்கவும்.
@read-aloud
Paste your text, or press [Open file] for a PDF or text file.=>टेक्स्ट चिपकाएँ, या PDF या टेक्स्ट फ़ाइल के लिए [Open file] दबाएँ।=>உரையை ஒட்டவும், அல்லது PDF, உரைக் கோப்புக்கு [Open file] அழுத்தவும்.
Choose a voice and speed, then press play.=>आवाज़ और रफ़्तार चुनें, फिर चलाएँ।=>குரலையும் வேகத்தையும் தேர்ந்தெடுத்து இயக்கவும்.
Follow the lit-up words. Click any sentence to jump there.=>चमकते शब्दों के साथ पढ़ें। किसी भी वाक्य पर जाने के लिए उस पर क्लिक करें।=>ஒளிரும் சொற்களைப் பின்தொடரவும். எந்த வாக்கியத்துக்கும் செல்ல அதைக் கிளிக் செய்யவும்.
@pronunciation-guide
Type a word or a short phrase in English.=>अंग्रेज़ी में कोई शब्द या छोटा वाक्यांश लिखें।=>ஆங்கிலத்தில் ஒரு சொல்லையோ சிறு தொடரையோ எழுதவும்.
Press play to hear it in American or British English.=>अमेरिकी या ब्रिटिश अंग्रेज़ी में सुनने के लिए चलाएँ।=>அமெரிக்க அல்லது பிரிட்டிஷ் ஆங்கிலத்தில் கேட்க இயக்கவும்.
Press [Slowly] to hear each sound, and read the phonetic spelling below.=>हर ध्वनि सुनने के लिए [Slowly] दबाएँ, और नीचे उच्चारण की वर्तनी पढ़ें।=>ஒவ்வொரு ஒலியையும் கேட்க [Slowly] அழுத்தவும்; கீழே ஒலிப்பு எழுத்தைப் படிக்கவும்.
@spelling-dictation
Type your word list, one word or sentence on each line.=>अपनी शब्द-सूची लिखें, हर लाइन पर एक शब्द या वाक्य।=>சொல் பட்டியலை எழுதவும், வரிக்கு ஒரு சொல் அல்லது வாக்கியம்.
Choose a voice and press [Start the test].=>आवाज़ चुनें और [Start the test] दबाएँ।=>குரலைத் தேர்ந்தெடுத்து [Start the test] அழுத்தவும்.
Type what you hear and press [Next]. [Again] repeats the word.=>जो सुनें वह लिखें और [Next] दबाएँ। [Again] शब्द दोहराता है।=>கேட்டதை எழுதி [Next] அழுத்தவும். [Again] சொல்லை மீண்டும் சொல்லும்.
See your marks, then press [Practise only the mistakes].=>अपने अंक देखें, फिर [Practise only the mistakes] दबाएँ।=>மதிப்பெண்களைப் பார்த்து, [Practise only the mistakes] அழுத்தவும்.
@teleprompter
Paste your script in the box.=>बॉक्स में अपनी स्क्रिप्ट चिपकाएँ।=>பெட்டியில் உங்கள் உரையை ஒட்டவும்.
Set the reading speed and text size. Turn on [Mirror the text] for a glass teleprompter.=>पढ़ने की रफ़्तार और अक्षरों का आकार चुनें। काँच वाले टेलीप्रॉम्प्टर के लिए [Mirror the text] चालू करें।=>வாசிப்பு வேகத்தையும் எழுத்தளவையும் அமைக்கவும். கண்ணாடி டெலிபிராம்ப்டருக்கு [Mirror the text] இயக்கவும்.
Press [Start]. The up and down keys change the speed, and Esc closes it.=>[Start] दबाएँ। ऊपर-नीचे की कुंजियाँ रफ़्तार बदलती हैं, और Esc बंद करता है।=>[Start] அழுத்தவும். மேல், கீழ் விசைகள் வேகத்தை மாற்றும்; Esc மூடும்.
@dictation-pad
Choose your language.=>अपनी भाषा चुनें।=>உங்கள் மொழியைத் தேர்ந்தெடுக்கவும்.
Tap the microphone and talk. Say “new line” to start a new line.=>माइक दबाकर बोलें। नई लाइन के लिए “new line” कहें।=>மைக்ரோஃபோனைத் தட்டிப் பேசவும். புதிய வரிக்கு “new line” என்று சொல்லவும்.
Tap again to stop. Each new take is added to the end of the note.=>रोकने के लिए फिर दबाएँ। हर नई रिकॉर्डिंग नोट के अंत में जुड़ती है।=>நிறுத்த மீண்டும் தட்டவும். ஒவ்வொரு புதிய பதிவும் குறிப்பின் முடிவில் சேரும்.
Turn on [Tidy up] to drop “um” and fix capitals, then copy or save the note.=>“um” हटाने और बड़े अक्षर ठीक करने के लिए [Tidy up] चालू करें, फिर नोट कॉपी या सेव करें।=>“um” நீக்கவும் பெரிய எழுத்துகளைச் சரிசெய்யவும் [Tidy up] இயக்கி, குறிப்பை நகலெடுக்கவும் அல்லது சேமிக்கவும்.
@speaking-pace
Record a practice talk, or press [Use a recording].=>अभ्यास की बात रिकॉर्ड करें, या [Use a recording] दबाएँ।=>பயிற்சிப் பேச்சைப் பதிவு செய்யவும், அல்லது [Use a recording] அழுத்தவும்.
Wait while your words are read on this device.=>इसी डिवाइस पर आपके शब्द पढ़े जाने तक रुकें।=>இந்தச் சாதனத்தில் உங்கள் சொற்கள் படிக்கப்படும் வரை காத்திருக்கவும்.
See your words per minute, long pauses and filler words, then try again.=>प्रति मिनट शब्द, लंबे विराम और भराव के शब्द देखें, फिर दोबारा करें।=>நிமிடத்துக்கான சொற்கள், நீண்ட இடைவெளிகள், நிரப்புச் சொற்களைப் பார்த்து மீண்டும் முயலவும்.
@object-remover
$photo
Set the [Brush size] and paint over what you want gone.=>[Brush size] चुनें और जिसे हटाना है उस पर ब्रश चलाएँ।=>[Brush size] அமைத்து, நீக்க வேண்டியதன் மேல் வரையவும்.
Check the result. Paint again if something is left, or undo.=>नतीजा देखें। कुछ बचा हो तो फिर ब्रश चलाएँ, या वापस लें।=>முடிவைப் பார்க்கவும். ஏதாவது மிச்சமிருந்தால் மீண்டும் வரையவும், அல்லது மீட்கவும்.
$savepic
@blur-redact
$photo
Choose [Blur], [Pixelate] or [Solid block].=>[Blur], [Pixelate] या [Solid block] चुनें।=>[Blur], [Pixelate] அல்லது [Solid block] தேர்ந்தெடுக்கவும்.
Drag over each face, number or private detail. Use a solid block for anything that must never be read.=>हर चेहरे, नंबर या निजी जानकारी पर खींचें। जो कभी पढ़ा न जाए उसके लिए ठोस ब्लॉक लगाएँ।=>ஒவ்வொரு முகம், எண் அல்லது தனிப்பட்ட விவரத்தின் மேல் இழுக்கவும். யாரும் படிக்கவே கூடாததற்குத் திடமான கட்டத்தைப் பயன்படுத்தவும்.
$savepic
@screenshot-studio
Open or paste a screenshot, or press [Capture screen].=>स्क्रीनशॉट खोलें या चिपकाएँ, या [Capture screen] दबाएँ।=>திரைப்பிடிப்பைத் திறக்கவும் அல்லது ஒட்டவும், அல்லது [Capture screen] அழுத்தவும்.
$frame
Use [Point], [Text] and [Hide] to add arrows, words and blur.=>तीर, शब्द और धुंधलापन जोड़ने के लिए [Point], [Text] और [Hide] का इस्तेमाल करें।=>அம்புகள், சொற்கள், மங்கல் சேர்க்க [Point], [Text], [Hide] பயன்படுத்தவும்.
$savepic
@browser-mockup macos-window-frame windows-window-frame phone-mockup laptop-mockup
Open or paste a picture, or press [Try a sample]. The frame is already chosen for you.=>तस्वीर खोलें या चिपकाएँ, या [Try a sample] दबाएँ। फ़्रेम पहले से चुना हुआ है।=>படத்தைத் திறக்கவும் அல்லது ஒட்டவும், அல்லது [Try a sample] அழுத்தவும். சட்டம் ஏற்கெனவே தேர்ந்தெடுக்கப்பட்டுள்ளது.
$frame
Change the [Shadow], [Tilt] and [Space around] until it looks right. Double-click any text to change it.=>[Shadow], [Tilt] और [Space around] बदलें जब तक ठीक न लगे। किसी भी टेक्स्ट को बदलने के लिए उस पर डबल-क्लिक करें।=>சரியாகத் தோன்றும் வரை [Shadow], [Tilt], [Space around] மாற்றவும். உரையை மாற்ற அதை இருமுறை கிளிக் செய்யவும்.
$savepic
@social-image-maker og-image
Choose the size under [Made for], then pick one of the [Designs].=>[Made for] में आकार चुनें, फिर [Designs] में से एक लें।=>[Made for] பகுதியில் அளவைத் தேர்ந்தெடுத்து, [Designs] பகுதியிலிருந்து ஒன்றை எடுக்கவும்.
Click the words to write your own. Add photos, shapes or stickers.=>अपने शब्द लिखने के लिए टेक्स्ट पर क्लिक करें। फ़ोटो, आकृतियाँ या स्टिकर जोड़ें।=>உங்கள் சொற்களை எழுத உரையைக் கிளிக் செய்யவும். படங்கள், வடிவங்கள், ஸ்டிக்கர்களைச் சேர்க்கவும்.
Change the colour or picture behind it in [Backdrop].=>पीछे का रंग या तस्वीर [Backdrop] में बदलें।=>பின்னால் உள்ள நிறத்தையோ படத்தையோ [Backdrop] பகுதியில் மாற்றவும்.
$savepic
@profile-picture-maker
Add a photo of yourself.=>अपनी फ़ोटो जोड़ें।=>உங்கள் படத்தைச் சேர்க்கவும்.
Drag to move it and scroll to zoom. Choose a circle, rounded or square shape.=>खिसकाने के लिए खींचें और ज़ूम के लिए स्क्रॉल करें। गोल, गोल कोनों वाला या चौकोर आकार चुनें।=>நகர்த்த இழுக்கவும், பெரிதாக்க உருட்டவும். வட்டம், வளைந்த மூலை அல்லது சதுரத்தைத் தேர்ந்தெடுக்கவும்.
Change the background and add a coloured [Ring].=>बैकग्राउंड बदलें और रंगीन [Ring] जोड़ें।=>பின்னணியை மாற்றி, வண்ண [Ring] சேர்க்கவும்.
$savepic
@sign-pdf
$pdf
Draw your signature, type it, or use a photo of the one on paper.=>हस्ताक्षर बनाएँ, लिखें, या काग़ज़ वाले हस्ताक्षर की फ़ोटो लगाएँ।=>கையொப்பத்தை வரையவும், எழுதவும், அல்லது தாளில் உள்ளதன் படத்தைப் பயன்படுத்தவும்.
Click where it should go. Drag to move it, and add the date if you need it.=>जहाँ लगाना है वहाँ क्लिक करें। खिसकाने के लिए खींचें, और ज़रूरत हो तो तारीख़ जोड़ें।=>வைக்க வேண்டிய இடத்தில் கிளிக் செய்யவும். நகர்த்த இழுக்கவும்; தேவைப்பட்டால் தேதியைச் சேர்க்கவும்.
$savepdf
@pdf-annotator
$pdf
Choose [Highlight], [Underline], [Pen], [Tick] or [Comment].=>[Highlight], [Underline], [Pen], [Tick] या [Comment] चुनें।=>[Highlight], [Underline], [Pen], [Tick] அல்லது [Comment] தேர்ந்தெடுக்கவும்.
Drag over the words, or draw on the page. Click a mark to change or remove it.=>शब्दों पर खींचें, या पेज पर बनाएँ। निशान बदलने या हटाने के लिए उस पर क्लिक करें।=>சொற்களின் மேல் இழுக்கவும், அல்லது பக்கத்தில் வரையவும். குறியை மாற்றவோ நீக்கவோ அதைக் கிளிக் செய்யவும்.
$savepdf
@pdf-organizer
$pdf
Drag the pages into the order you want.=>पेज खींचकर अपने क्रम में रखें।=>பக்கங்களை விரும்பிய வரிசையில் இழுக்கவும்.
Choose pages to turn, copy, delete or save on their own. You can also add another file.=>पेज चुनकर घुमाएँ, कॉपी करें, मिटाएँ या अलग सेव करें। दूसरी फ़ाइल भी जोड़ सकते हैं।=>பக்கங்களைத் தேர்ந்தெடுத்துத் திருப்பவும், நகலெடுக்கவும், நீக்கவும் அல்லது தனியாகச் சேமிக்கவும். வேறு கோப்பையும் சேர்க்கலாம்.
$savepdf
@pdf-viewer
$pdf
Turn pages with the buttons or type a page number. Zoom in and out as you like.=>बटन से पेज बदलें या पेज नंबर लिखें। ज़ूम घटाएँ-बढ़ाएँ।=>பொத்தான்களால் பக்கத்தைத் திருப்பவும் அல்லது பக்க எண்ணை எழுதவும். விரும்பியபடி பெரிதாக்கவும், சிறிதாக்கவும்.
Use [Find] for a word, [Two pages] for a book view and [Night] for dark pages.=>शब्द के लिए [Find], किताब जैसा देखने के लिए [Two pages] और गहरे पेज के लिए [Night] दबाएँ।=>சொல்லைத் தேட [Find], புத்தகத் தோற்றத்துக்கு [Two pages], இருண்ட பக்கங்களுக்கு [Night] பயன்படுத்தவும்.
@pdf-presentation
Open your slides as a PDF.=>अपनी स्लाइड PDF के रूप में खोलें।=>உங்கள் ஸ்லைடுகளை PDF ஆகத் திறக்கவும்.
Choose whether slides change by themselves, then press [Present].=>तय करें कि स्लाइड अपने आप बदलें या नहीं, फिर [Present] दबाएँ।=>ஸ்லைடுகள் தானாக மாற வேண்டுமா என்று தேர்ந்தெடுத்து, [Present] அழுத்தவும்.
Use the arrow keys or a clicker. Press L for the laser pointer.=>तीर वाली कुंजियाँ या क्लिकर इस्तेमाल करें। लेज़र पॉइंटर के लिए L दबाएँ।=>அம்பு விசைகளையோ கிளிக்கரையோ பயன்படுத்தவும். லேசர் சுட்டிக்கு L அழுத்தவும்.
@csv-studio
$table
Click a cell to change it. Use [Filter], [Replace] and [Clean up…] to tidy the list.=>सेल बदलने के लिए उस पर क्लिक करें। सूची ठीक करने के लिए [Filter], [Replace] और [Clean up…] दबाएँ।=>கலத்தை மாற்ற அதைக் கிளிக் செய்யவும். பட்டியலைச் சீராக்க [Filter], [Replace], [Clean up…] பயன்படுத்தவும்.
Add a row or column if you need one, or open the chart view.=>ज़रूरत हो तो पंक्ति या कॉलम जोड़ें, या चार्ट देखें।=>தேவைப்பட்டால் வரிசை அல்லது நெடுவரிசை சேர்க்கவும், அல்லது விளக்கப்படத்தைப் பார்க்கவும்.
Press [Save as…] for CSV, Excel, JSON, TSV, SQL or Markdown.=>CSV, Excel, JSON, TSV, SQL या Markdown के लिए [Save as…] दबाएँ।=>CSV, Excel, JSON, TSV, SQL அல்லது Markdown-க்கு [Save as…] அழுத்தவும்.
@csv-charts
$table
Choose the kind of chart, then the rows and the values to show.=>चार्ट का प्रकार चुनें, फिर दिखाने वाली पंक्तियाँ और मान।=>விளக்கப்பட வகையையும், காட்ட வேண்டிய வரிசைகளையும் மதிப்புகளையும் தேர்ந்தெடுக்கவும்.
Give it a title, then press [Save as picture].=>शीर्षक दें, फिर [Save as picture] दबाएँ।=>தலைப்பு கொடுத்து, [Save as picture] அழுத்தவும்.
@csv-analyzer
$table
See the type, spread, average and gaps of every column.=>हर कॉलम का प्रकार, फैलाव, औसत और खाली जगहें देखें।=>ஒவ்வொரு நெடுவரிசையின் வகை, பரவல், சராசரி, வெற்றிடங்களைப் பார்க்கவும்.
Look at the most common values to spot mistakes, such as two spellings of one name.=>ग़लतियाँ पकड़ने के लिए सबसे आम मान देखें, जैसे एक नाम की दो वर्तनी।=>ஒரே பெயரின் இரு எழுத்துமுறை போன்ற தவறுகளைக் கண்டறிய, அடிக்கடி வரும் மதிப்புகளைப் பார்க்கவும்.
@json-studio json-viewer
Paste your JSON, or press [Open] for a file.=>अपना JSON चिपकाएँ, या फ़ाइल के लिए [Open] दबाएँ।=>உங்கள் JSON-ஐ ஒட்டவும், அல்லது கோப்புக்கு [Open] அழுத்தவும்.
Read it in the [Tree]. Find a name or value, and click a line to copy its path.=>[Tree] में पढ़ें। नाम या मान खोजें, और उसका पथ कॉपी करने के लिए लाइन पर क्लिक करें।=>[Tree] இல் படிக்கவும். பெயரையோ மதிப்பையோ தேடவும்; பாதையை நகலெடுக்க வரியைக் கிளிக் செய்யவும்.
Press [Format] to make it neat, or [Repair] to fix small mistakes.=>साफ़-सुथरा करने के लिए [Format] और छोटी ग़लतियाँ ठीक करने के लिए [Repair] दबाएँ।=>ஒழுங்காக்க [Format], சிறு தவறுகளைச் சரிசெய்ய [Repair] அழுத்தவும்.
Switch to YAML, CSV, SQL or TypeScript, then copy or save it.=>YAML, CSV, SQL या TypeScript में बदलें, फिर कॉपी या सेव करें।=>YAML, CSV, SQL அல்லது TypeScript-க்கு மாற்றி, நகலெடுக்கவும் அல்லது சேமிக்கவும்.
@markdown-editor
Write in the left box, or paste your text.=>बाएँ बॉक्स में लिखें, या टेक्स्ट चिपकाएँ।=>இடப் பெட்டியில் எழுதவும், அல்லது உரையை ஒட்டவும்.
Read the finished page on the right. Choose [Write], [Both] or [Read] to change the view.=>दाईं ओर तैयार पेज पढ़ें। दृश्य बदलने के लिए [Write], [Both] या [Read] चुनें।=>வலப்புறம் முடிந்த பக்கத்தைப் படிக்கவும். காட்சியை மாற்ற [Write], [Both] அல்லது [Read] தேர்ந்தெடுக்கவும்.
Save it as Markdown, a web page or a PDF.=>इसे Markdown, वेब पेज या PDF के रूप में सेव करें।=>Markdown, வலைப்பக்கம் அல்லது PDF ஆகச் சேமிக்கவும்.
@latex-editor
Type a formula, tap the symbols, or choose one under [Start from].=>फ़ॉर्मूला लिखें, चिह्न दबाएँ, या [Start from] में से चुनें।=>சூத்திரத்தை எழுதவும், குறியீடுகளைத் தட்டவும், அல்லது [Start from] பகுதியில் தேர்ந்தெடுக்கவும்.
Set the size, colour and background.=>आकार, रंग और बैकग्राउंड चुनें।=>அளவு, நிறம், பின்னணியை அமைக்கவும்.
Press [Copy picture], [PNG] or [SVG], or [Copy MathML] for Word.=>[Copy picture], [PNG] या [SVG] दबाएँ, या Word के लिए [Copy MathML]।=>[Copy picture], [PNG] அல்லது [SVG] அழுத்தவும்; Word-க்கு [Copy MathML].
@playground css-playground js-playground
Write or paste your code in the editor.=>एडिटर में कोड लिखें या चिपकाएँ।=>எடிட்டரில் குறியீட்டை எழுதவும் அல்லது ஒட்டவும்.
Press [Run], or turn on [Run as I type].=>[Run] दबाएँ, या [Run as I type] चालू करें।=>[Run] அழுத்தவும், அல்லது [Run as I type] இயக்கவும்.
Look at the [Preview]. Errors and messages show in the [Console].=>[Preview] देखें। ग़लतियाँ और संदेश [Console] में दिखते हैं।=>[Preview] பார்க்கவும். பிழைகளும் செய்திகளும் [Console] இல் தெரியும்.
Press [Save] to keep your work as a file.=>काम को फ़ाइल में रखने के लिए [Save] दबाएँ।=>வேலையைக் கோப்பாக வைக்க [Save] அழுத்தவும்.
@batch-image-processor
Add all your pictures at once.=>सारी तस्वीरें एक साथ जोड़ें।=>எல்லாப் படங்களையும் ஒரேயடியாகச் சேர்க்கவும்.
Choose the new size, colours, watermark, border and file type. The same settings go on every picture.=>नया आकार, रंग, वॉटरमार्क, किनारा और फ़ाइल प्रकार चुनें। यही सेटिंग हर तस्वीर पर लगती है।=>புதிய அளவு, நிறங்கள், வாட்டர்மார்க், ஓரம், கோப்பு வகையைத் தேர்ந்தெடுக்கவும். அதே அமைப்புகள் எல்லாப் படங்களுக்கும் பொருந்தும்.
Set [File names], and turn on [Keep each file under a size] if there is a limit.=>[File names] तय करें, और सीमा हो तो [Keep each file under a size] चालू करें।=>[File names] அமைக்கவும்; வரம்பு இருந்தால் [Keep each file under a size] இயக்கவும்.
Check the preview, then press [Save].=>झलक देखें, फिर [Save] दबाएँ।=>முன்னோட்டத்தைப் பார்த்து [Save] அழுத்தவும்.
@invoice-generator quotation-generator receipt-generator simple-bill proforma-invoice purchase-order credit-note timesheet-invoice
Fill in your name and address, and the other person's.=>अपना और सामने वाले का नाम और पता भरें।=>உங்கள் பெயர், முகவரியையும் மற்றவருடையதையும் நிரப்பவும்.
Press [Add item] for each line, with its quantity and price. The total is worked out for you.=>हर लाइन के लिए [Add item] दबाएँ, मात्रा और दाम डालें। जोड़ अपने आप निकलता है।=>ஒவ்வொரு வரிக்கும் [Add item] அழுத்தி, அளவையும் விலையையும் இடவும். மொத்தம் தானாகக் கணக்கிடப்படும்.
Choose the tax, discount and notes you need.=>ज़रूरत के हिसाब से टैक्स, छूट और नोट चुनें।=>தேவையான வரி, தள்ளுபடி, குறிப்புகளைத் தேர்ந்தெடுக்கவும்.
Pick a design and colour, check the [Preview], then save or press [Print].=>डिज़ाइन और रंग चुनें, [Preview] देखें, फिर सेव करें या [Print] दबाएँ।=>வடிவமைப்பையும் நிறத்தையும் தேர்ந்தெடுத்து, [Preview] பார்த்து, சேமிக்கவும் அல்லது [Print] அழுத்தவும்.
@packing-slip
Fill in your address and the delivery address.=>अपना पता और डिलीवरी का पता भरें।=>உங்கள் முகவரியையும் டெலிவரி முகவரியையும் நிரப்பவும்.
Press [Add item] for everything in the parcel, with how many were ordered and packed.=>पार्सल की हर चीज़ के लिए [Add item] दबाएँ, और लिखें कि कितनी मँगाई और कितनी पैक की।=>பார்சலில் உள்ள ஒவ்வொன்றுக்கும் [Add item] அழுத்தி, எத்தனை ஆர்டர் செய்யப்பட்டது, எத்தனை பேக் செய்யப்பட்டது என்று இடவும்.
Check the [Preview], then save it or press [Print].=>[Preview] देखें, फिर सेव करें या [Print] दबाएँ।=>[Preview] பார்த்து, சேமிக்கவும் அல்லது [Print] அழுத்தவும்.
@expense-report
Fill in your name and what the trip or project was.=>अपना नाम और यात्रा या प्रोजेक्ट का विवरण भरें।=>உங்கள் பெயரையும் பயணம் அல்லது திட்ட விவரத்தையும் நிரப்பவும்.
Press [Add item] for each expense. The total is added up for you.=>हर खर्च के लिए [Add item] दबाएँ। जोड़ अपने आप होता है।=>ஒவ்வொரு செலவுக்கும் [Add item] அழுத்தவும். மொத்தம் தானாகக் கூட்டப்படும்.
Add notes and the name of the person who approves it.=>नोट और मंज़ूरी देने वाले का नाम जोड़ें।=>குறிப்புகளையும் ஒப்புதல் தருபவரின் பெயரையும் சேர்க்கவும்.
Check the [Preview], then save it or press [Print].=>[Preview] देखें, फिर सेव करें या [Print] दबाएँ।=>[Preview] பார்த்து, சேமிக்கவும் அல்லது [Print] அழுத்தவும்.
@stopwatch
Press the start button, or Space.=>शुरू करने का बटन या Space दबाएँ।=>தொடங்கும் பொத்தானையோ Space விசையையோ அழுத்தவும்.
Press [Lap] to note a time. The best and slowest laps are marked.=>समय दर्ज करने के लिए [Lap] दबाएँ। सबसे तेज़ और धीमे लैप पर निशान रहता है।=>நேரத்தைக் குறிக்க [Lap] அழுத்தவும். வேகமான, மெதுவான சுற்றுகள் குறிக்கப்படும்.
Press [Pause] to stop, then [Copy] the times or [Reset].=>रोकने के लिए [Pause] दबाएँ, फिर समय [Copy] करें या [Reset]।=>நிறுத்த [Pause] அழுத்தவும்; பிறகு நேரங்களை [Copy] செய்யவும் அல்லது [Reset].
@countdown-timer
Set the time, or choose one under [Quick start].=>समय तय करें, या [Quick start] में से चुनें।=>நேரத்தை அமைக்கவும், அல்லது [Quick start] பகுதியில் தேர்ந்தெடுக்கவும்.
Give it a name if you like, then press [Start timer].=>चाहें तो नाम दें, फिर [Start timer] दबाएँ।=>விரும்பினால் பெயர் கொடுத்து, [Start timer] அழுத்தவும்.
Start more timers the same way. They run side by side.=>इसी तरह और टाइमर चलाएँ। वे साथ-साथ चलते हैं।=>இதேபோல் மேலும் டைமர்களைத் தொடங்கவும். அவை ஒன்றாக இயங்கும்.
Keep the tab open to hear the bell.=>घंटी सुनने के लिए टैब खुला रखें।=>மணியைக் கேட்கத் தாவலைத் திறந்து வைக்கவும்.
@pomodoro-timer
Press [Add a task] and write what you are working on.=>[Add a task] दबाएँ और लिखें कि क्या कर रहे हैं।=>[Add a task] அழுத்தி, செய்யும் வேலையை எழுதவும்.
Start the timer and work until the bell.=>टाइमर चलाएँ और घंटी बजने तक काम करें।=>டைமரைத் தொடங்கி, மணி அடிக்கும் வரை வேலை செய்யவும்.
Take the break, then start the next round. [Skip] moves on early.=>ब्रेक लें, फिर अगला राउंड शुरू करें। [Skip] जल्दी आगे ले जाता है।=>இடைவேளை எடுத்து, அடுத்த சுற்றைத் தொடங்கவும். [Skip] முன்கூட்டியே நகர்த்தும்.
Change the minutes under [Lengths].=>मिनट [Lengths] में बदलें।=>நிமிடங்களை [Lengths] பகுதியில் மாற்றவும்.
@world-clock
Press [Add a city] and type a city or country.=>[Add a city] दबाएँ और शहर या देश लिखें।=>[Add a city] அழுத்தி, நகரம் அல்லது நாட்டை எழுதவும்.
Move the slider under [Plan a call] to see the time in every city.=>हर शहर का समय देखने के लिए [Plan a call] का स्लाइडर खिसकाएँ।=>ஒவ்வொரு நகரின் நேரத்தையும் பார்க்க [Plan a call] ஸ்லைடரை நகர்த்தவும்.
Press [Copy times] to send them to others.=>दूसरों को भेजने के लिए [Copy times] दबाएँ।=>மற்றவர்களுக்கு அனுப்ப [Copy times] அழுத்தவும்.
@qr-scanner
Press [Use camera] and allow it, or open a picture of the code.=>[Use camera] दबाकर अनुमति दें, या कोड की तस्वीर खोलें।=>[Use camera] அழுத்தி அனுமதிக்கவும், அல்லது குறியீட்டின் படத்தைத் திறக்கவும்.
Hold the code inside the view until it is read.=>पढ़े जाने तक कोड को फ़्रेम में रखें।=>படிக்கப்படும் வரை குறியீட்டைக் காட்சிக்குள் வைக்கவும்.
Check where a link goes before you open it, or copy the text.=>लिंक खोलने से पहले देखें कि वह कहाँ जाता है, या टेक्स्ट कॉपी करें।=>இணைப்பைத் திறக்கும் முன் அது எங்கே செல்கிறது என்று பார்க்கவும், அல்லது உரையை நகலெடுக்கவும்.
@image-viewer
Open one picture or a whole folder of them.=>एक तस्वीर या पूरा फ़ोल्डर खोलें।=>ஒரு படத்தையோ முழுக் கோப்புறையையோ திறக்கவும்.
Use [Previous] and [Next], or the arrow keys.=>[Previous] और [Next], या तीर वाली कुंजियाँ दबाएँ।=>[Previous], [Next] அல்லது அம்பு விசைகளைப் பயன்படுத்தவும்.
Zoom in to look closely, or start the slideshow.=>पास से देखने के लिए ज़ूम करें, या स्लाइडशो चलाएँ।=>அருகில் பார்க்கப் பெரிதாக்கவும், அல்லது ஸ்லைடுஷோவைத் தொடங்கவும்.
@folder-overview
Press [Choose a folder]. Nothing in it is changed.=>[Choose a folder] दबाएँ। उसमें कुछ नहीं बदलता।=>[Choose a folder] அழுத்தவும். அதில் எதுவும் மாறாது.
See the biggest files, the file types and the size of each folder inside.=>सबसे बड़ी फ़ाइलें, फ़ाइल प्रकार और अंदर के हर फ़ोल्डर का आकार देखें।=>பெரிய கோப்புகள், கோப்பு வகைகள், உள்ளே உள்ள ஒவ்வொரு கோப்புறையின் அளவைப் பார்க்கவும்.
Look under [Exact copies] for repeated files.=>दोहरी फ़ाइलों के लिए [Exact copies] देखें।=>ஒரே மாதிரிக் கோப்புகளுக்கு [Exact copies] பார்க்கவும்.
Press [Save list (CSV)] to keep the list.=>सूची रखने के लिए [Save list (CSV)] दबाएँ।=>பட்டியலை வைக்க [Save list (CSV)] அழுத்தவும்.
@keyboard-inspector
Open the page and click on it once.=>पेज खोलें और उस पर एक बार क्लिक करें।=>பக்கத்தைத் திறந்து ஒருமுறை கிளிக் செய்யவும்.
Press each key. A key that works lights up.=>हर कुंजी दबाएँ। जो काम करती है वह चमकती है।=>ஒவ்வொரு விசையையும் அழுத்தவும். வேலை செய்யும் விசை ஒளிரும்.
Read [Event details] for the names used in JavaScript.=>JavaScript वाले नामों के लिए [Event details] पढ़ें।=>JavaScript பெயர்களுக்கு [Event details] படிக்கவும்.
@browser-info
Open the page. The details fill in by themselves.=>पेज खोलें। जानकारी अपने आप भर जाती है।=>பக்கத்தைத் திறக்கவும். விவரங்கள் தானாக நிரம்பும்.
Look through your browser, screen, graphics and features.=>अपना ब्राउज़र, स्क्रीन, ग्राफ़िक्स और सुविधाएँ देखें।=>உங்கள் உலாவி, திரை, கிராஃபிக்ஸ், வசதிகளைப் பார்க்கவும்.
Press [Copy report] to paste it into a message or bug report.=>संदेश या बग रिपोर्ट में चिपकाने के लिए [Copy report] दबाएँ।=>செய்தியிலோ பிழை அறிக்கையிலோ ஒட்ட [Copy report] அழுத்தவும்.
@svg-viewer
Press [Open SVG], or paste the code into [SVG code].=>[Open SVG] दबाएँ, या कोड [SVG code] में चिपकाएँ।=>[Open SVG] அழுத்தவும், அல்லது குறியீட்டை [SVG code] பகுதியில் ஒட்டவும்.
Tap a colour to change it everywhere in the drawing.=>रंग दबाकर उसे पूरे चित्र में बदलें।=>நிறத்தைத் தட்டி, படம் முழுவதும் அதை மாற்றவும்.
Set the size, then save it as an SVG or a picture.=>आकार चुनें, फिर SVG या तस्वीर के रूप में सेव करें।=>அளவை அமைத்து, SVG அல்லது படமாகச் சேமிக்கவும்.
@code-to-image
Paste your code and check the [Language].=>कोड चिपकाएँ और [Language] जाँचें।=>குறியீட்டை ஒட்டி [Language] சரிபார்க்கவும்.
Choose a look, backdrop and window. [Mark lines] points at the important ones.=>रूप, बैकड्रॉप और विंडो चुनें। [Mark lines] ज़रूरी लाइनें दिखाता है।=>தோற்றம், பின்புலம், சாளரத்தைத் தேர்ந்தெடுக்கவும். [Mark lines] முக்கிய வரிகளைக் காட்டும்.
$savepic
@text-shadow
Choose a ready look under [Start from], and click the words to write your own.=>[Start from] में तैयार रूप चुनें, और अपने शब्द लिखने के लिए टेक्स्ट पर क्लिक करें।=>[Start from] பகுதியில் தயார் தோற்றத்தைத் தேர்ந்தெடுக்கவும்; சொந்தச் சொற்களுக்கு உரையைக் கிளிக் செய்யவும்.
Move the sliders for each shadow, or press [Add] for another one.=>हर छाया के स्लाइडर खिसकाएँ, या एक और के लिए [Add] दबाएँ।=>ஒவ்வொரு நிழலின் ஸ்லைடர்களை நகர்த்தவும், அல்லது இன்னொன்றுக்கு [Add] அழுத்தவும்.
$css
@border-radius
Drag the corners of the shape, or press [Surprise me].=>आकृति के कोने खींचें, या [Surprise me] दबाएँ।=>வடிவத்தின் மூலைகளை இழுக்கவும், அல்லது [Surprise me] அழுத்தவும்.
Set the width, height and colours to match your page.=>अपने पेज के हिसाब से चौड़ाई, ऊँचाई और रंग चुनें।=>உங்கள் பக்கத்துக்கேற்ப அகலம், உயரம், நிறங்களை அமைக்கவும்.
$css
@neo-brutalism
Choose the colours for the card and button.=>कार्ड और बटन के रंग चुनें।=>அட்டை, பொத்தானின் நிறங்களைத் தேர்ந்தெடுக்கவும்.
Set the line thickness, corners and hard shadow. Hover over the button to feel it.=>रेखा की मोटाई, कोने और गहरी छाया चुनें। असर देखने के लिए बटन पर माउस ले जाएँ।=>கோட்டின் தடிமன், மூலைகள், திட நிழலை அமைக்கவும். விளைவை உணர, பொத்தானின் மேல் சுட்டியை வைக்கவும்.
$css
@spacing-scale
Choose [Even steps] or [Growing], and set the base size.=>[Even steps] या [Growing] चुनें, और मूल आकार तय करें।=>[Even steps] அல்லது [Growing] தேர்ந்தெடுத்து, அடிப்படை அளவை அமைக்கவும்.
Tap a size to try it on the sample card.=>नमूना कार्ड पर आज़माने के लिए कोई आकार दबाएँ।=>மாதிரி அட்டையில் முயல ஓர் அளவைத் தட்டவும்.
Choose CSS, Tailwind, SCSS or tokens under [Write it as], then copy the code.=>[Write it as] में CSS, Tailwind, SCSS या टोकन चुनें, फिर कोड कॉपी करें।=>[Write it as] பகுதியில் CSS, Tailwind, SCSS அல்லது டோக்கன்களைத் தேர்ந்தெடுத்து, குறியீட்டை நகலெடுக்கவும்.
@mesh-gradient
Press [Shuffle] until you like the colours.=>रंग पसंद आने तक [Shuffle] दबाएँ।=>நிறங்கள் பிடிக்கும் வரை [Shuffle] அழுத்தவும்.
Drag the colour points, and change their colour and [Spread].=>रंग के बिंदु खींचें, और उनका रंग और [Spread] बदलें।=>நிறப் புள்ளிகளை இழுத்து, அவற்றின் நிறத்தையும் [Spread] ஐயும் மாற்றவும்.
Copy the CSS, or press [Save as a picture].=>CSS कॉपी करें, या [Save as a picture] दबाएँ।=>CSS-ஐ நகலெடுக்கவும், அல்லது [Save as a picture] அழுத்தவும்.
@background-generator
Choose a [Pattern], such as waves, hills or bubbles.=>[Pattern] चुनें, जैसे लहरें, पहाड़ियाँ या बुलबुले।=>அலைகள், குன்றுகள், குமிழ்கள் போன்ற [Pattern] தேர்ந்தெடுக்கவும்.
Press [New one] for a fresh version, and change the colours and detail.=>नया रूप पाने के लिए [New one] दबाएँ, और रंग और बारीकी बदलें।=>புதிய வடிவத்துக்கு [New one] அழுத்தி, நிறங்களையும் நுணுக்கத்தையும் மாற்றவும்.
Choose the screen size and press [Save], or press [Save SVG].=>स्क्रीन का आकार चुनकर [Save] दबाएँ, या [Save SVG] दबाएँ।=>திரை அளவைத் தேர்ந்தெடுத்து [Save] அழுத்தவும், அல்லது [Save SVG] அழுத்தவும்.
@noise-texture
Choose a [Texture], such as paper, fabric or film grain.=>[Texture] चुनें, जैसे काग़ज़, कपड़ा या फ़िल्म ग्रेन।=>காகிதம், துணி, பிலிம் துகள் போன்ற [Texture] தேர்ந்தெடுக்கவும்.
Set the [Fineness], strength and colours.=>[Fineness], गहराई और रंग चुनें।=>[Fineness], வலிமை, நிறங்களை அமைக்கவும்.
Press [Save the tile]. It repeats without a seam.=>[Save the tile] दबाएँ। यह बिना जोड़ दिखे दोहराता है।=>[Save the tile] அழுத்தவும். அது இணைப்பு தெரியாமல் திரும்பத் திரும்ப வரும்.
@font-pairing
Look through [Good pairs], or choose [Mix your own].=>[Good pairs] देखें, या [Mix your own] चुनें।=>[Good pairs] பார்க்கவும், அல்லது [Mix your own] தேர்ந்தெடுக்கவும்.
Type your own words, and set the heading and text sizes.=>अपने शब्द लिखें, और शीर्षक और टेक्स्ट का आकार चुनें।=>உங்கள் சொற்களை எழுதி, தலைப்பு, உரை அளவுகளை அமைக்கவும்.
Copy the font names or code into your project.=>फ़ॉन्ट के नाम या कोड अपने प्रोजेक्ट में कॉपी करें।=>எழுத்துருப் பெயர்களையோ குறியீட்டையோ உங்கள் திட்டத்துக்கு நகலெடுக்கவும்.
@font-preview
Write your own words under [Words to try].=>[Words to try] में अपने शब्द लिखें।=>[Words to try] பகுதியில் உங்கள் சொற்களை எழுதவும்.
Compare the fonts. Choose serif or sans, and regular or bold.=>फ़ॉन्ट की तुलना करें। सेरिफ़ या सैन्स, और सामान्य या मोटा चुनें।=>எழுத்துருக்களை ஒப்பிடவும். செரிஃப் அல்லது சான்ஸ், சாதாரண அல்லது தடித்த வகையைத் தேர்ந்தெடுக்கவும்.
Press [Open a font file] to see every letter in your own font.=>अपने फ़ॉन्ट का हर अक्षर देखने के लिए [Open a font file] दबाएँ।=>உங்கள் எழுத்துருவின் எல்லா எழுத்துகளையும் பார்க்க [Open a font file] அழுத்தவும்.
@cgpa-calculator
Choose your [University / board].=>अपना [University / board] चुनें।=>உங்கள் [University / board] தேர்ந்தெடுக்கவும்.
Enter each subject's credits and grade, or your GPA for each semester.=>हर विषय के क्रेडिट और ग्रेड, या हर सेमेस्टर का GPA डालें।=>ஒவ்வொரு பாடத்தின் கிரெடிட், கிரேடு, அல்லது ஒவ்வொரு செமஸ்டரின் GPA இடவும்.
Read your GPA, CGPA and percentage.=>अपना GPA, CGPA और प्रतिशत देखें।=>உங்கள் GPA, CGPA, சதவீதத்தைப் பார்க்கவும்.
Use the [Target planner] to see what you need next.=>आगे कितना चाहिए, यह [Target planner] में देखें।=>அடுத்து எவ்வளவு தேவை என்று [Target planner] இல் பார்க்கவும்.
@attendance-planner
Enter [Classes attended] and [Classes held so far].=>[Classes attended] और [Classes held so far] भरें।=>[Classes attended], [Classes held so far] இடவும்.
Set the [Required attendance] of your college.=>अपने कॉलेज की [Required attendance] चुनें।=>உங்கள் கல்லூரியின் [Required attendance] அமைக்கவும்.
See how many classes you can miss, or how many you must attend.=>देखें कि कितनी कक्षाएँ छोड़ सकते हैं, या कितनी में जाना ज़रूरी है।=>எத்தனை வகுப்புகளைத் தவிர்க்கலாம், அல்லது எத்தனைக்குச் செல்ல வேண்டும் என்று பார்க்கவும்.
@timetable-maker
Give it a title, and choose the days and the number of periods.=>शीर्षक दें, और दिन और पीरियड की संख्या चुनें।=>தலைப்பு கொடுத்து, நாட்களையும் பாடவேளை எண்ணிக்கையையும் தேர்ந்தெடுக்கவும்.
Click a box and type the subject. Each subject gets its own colour.=>खाने पर क्लिक करके विषय लिखें। हर विषय को अपना रंग मिलता है।=>கட்டத்தைக் கிளிக் செய்து பாடத்தை எழுதவும். ஒவ்வொரு பாடத்துக்கும் தனி நிறம் கிடைக்கும்.
Press [Print], or save it as a PDF.=>[Print] दबाएँ, या PDF के रूप में सेव करें।=>[Print] அழுத்தவும், அல்லது PDF ஆகச் சேமிக்கவும்.
@citation-generator
Choose [Website], [Book] or [Journal], and the style your teacher wants.=>[Website], [Book] या [Journal] चुनें, और वह शैली जो आपके शिक्षक चाहते हैं।=>[Website], [Book] அல்லது [Journal] தேர்ந்தெடுத்து, ஆசிரியர் கேட்கும் பாணியையும் தேர்ந்தெடுக்கவும்.
Fill in the author, title, year and other boxes.=>लेखक, शीर्षक, साल और बाकी खाने भरें।=>ஆசிரியர், தலைப்பு, ஆண்டு மற்றும் பிற பெட்டிகளை நிரப்பவும்.
Press [Add to list] for each source, then [Copy all].=>हर स्रोत के लिए [Add to list] दबाएँ, फिर [Copy all]।=>ஒவ்வொரு மூலத்துக்கும் [Add to list] அழுத்தி, பிறகு [Copy all] அழுத்தவும்.
@study-planner
Press [Add exam] for each subject, with its date and how hard it is.=>हर विषय के लिए [Add exam] दबाएँ, तारीख़ और कठिनाई डालें।=>ஒவ்வொரு பாடத்துக்கும் [Add exam] அழுத்தி, தேதியையும் கடினத்தையும் இடவும்.
Set your [Study hours per day].=>[Study hours per day] तय करें।=>[Study hours per day] அமைக்கவும்.
Follow the plan and tick off what you finish.=>योजना के अनुसार पढ़ें और जो पूरा हो उस पर निशान लगाएँ।=>திட்டத்தைப் பின்பற்றி, முடித்தவற்றைக் குறிக்கவும்.
Press [Add to calendar (.ics)] to see it in your calendar.=>इसे अपने कैलेंडर में देखने के लिए [Add to calendar (.ics)] दबाएँ।=>உங்கள் நாட்காட்டியில் பார்க்க [Add to calendar (.ics)] அழுத்தவும்.
@regex-tester
Type a pattern, or choose one under [Common patterns].=>पैटर्न लिखें, या [Common patterns] में से चुनें।=>வடிவத்தை எழுதவும், அல்லது [Common patterns] பகுதியில் தேர்ந்தெடுக்கவும்.
Paste your words into [Test text]. Matches light up at once.=>अपने शब्द [Test text] में चिपकाएँ। मेल तुरंत चमकते हैं।=>உங்கள் சொற்களை [Test text] பகுதியில் ஒட்டவும். பொருத்தங்கள் உடனே ஒளிரும்.
Read [Matches & groups], or fill in [Replace with (optional)] to try a change.=>[Matches & groups] पढ़ें, या बदलाव आज़माने के लिए [Replace with (optional)] भरें।=>[Matches & groups] படிக்கவும், அல்லது மாற்றத்தை முயல [Replace with (optional)] நிரப்பவும்.
@cron-explainer
Type or paste a cron expression, such as 0 9 * * 1.=>क्रॉन एक्सप्रेशन लिखें या चिपकाएँ, जैसे 0 9 * * 1।=>0 9 * * 1 போன்ற கிரான் கோவையை எழுதவும் அல்லது ஒட்டவும்.
Read what it means in plain words.=>सरल शब्दों में उसका मतलब पढ़ें।=>எளிய சொற்களில் அதன் பொருளைப் படிக்கவும்.
Check the next run times, shown in your own time zone.=>अगली बार कब चलेगा देखें, आपके अपने समय में।=>அடுத்து எப்போது இயங்கும் என்று உங்கள் நேர மண்டலத்தில் பார்க்கவும்.
@api-tester
Choose GET, POST or another method, and type the address.=>GET, POST या कोई और तरीका चुनें, और पता लिखें।=>GET, POST அல்லது வேறு முறையைத் தேர்ந்தெடுத்து, முகவரியை எழுதவும்.
Add headers, one on each line, and a body if you need one.=>हर लाइन पर एक हेडर डालें, और ज़रूरत हो तो बॉडी।=>வரிக்கு ஒன்றாகத் தலைப்புகளையும், தேவைப்பட்டால் உள்ளடக்கத்தையும் சேர்க்கவும்.
Press Send, then read the status, time and answer. This tool needs the internet.=>Send दबाएँ, फिर स्टेटस, समय और जवाब पढ़ें। इस टूल को इंटरनेट चाहिए।=>Send அழுத்தி, நிலை, நேரம், பதிலைப் படிக்கவும். இந்தக் கருவிக்கு இணையம் தேவை.
@text-to-sql
Press [Load file] for a CSV, Excel or MySQL file, or try the [Sample].=>CSV, Excel या MySQL फ़ाइल के लिए [Load file] दबाएँ, या [Sample] आज़माएँ।=>CSV, Excel அல்லது MySQL கோப்புக்கு [Load file] அழுத்தவும், அல்லது [Sample] முயலவும்.
Ask in English, such as “average marks by department”.=>अंग्रेज़ी में पूछें, जैसे “average marks by department”।=>ஆங்கிலத்தில் கேட்கவும், உதாரணமாக “average marks by department”.
Check the SQL. You can change it and press Ctrl+Enter to run it again.=>SQL देखें। इसे बदलकर दोबारा चलाने के लिए Ctrl+Enter दबाएँ।=>SQL-ஐப் பார்க்கவும். அதை மாற்றி, மீண்டும் இயக்க Ctrl+Enter அழுத்தவும்.
See the answer as a table or chart, or save it as CSV.=>जवाब टेबल या चार्ट में देखें, या CSV में सेव करें।=>பதிலை அட்டவணை அல்லது விளக்கப்படமாகப் பார்க்கவும், அல்லது CSV ஆகச் சேமிக்கவும்.
@palette-generator
Choose a [Base colour] and a [Harmony].=>[Base colour] और [Harmony] चुनें।=>[Base colour], [Harmony] தேர்ந்தெடுக்கவும்.
Lock the colours you like, then press Space to shuffle the rest.=>पसंद के रंग लॉक करें, फिर बाकी बदलने के लिए Space दबाएँ।=>பிடித்த நிறங்களைப் பூட்டி, மற்றவற்றை மாற்ற Space அழுத்தவும்.
Press [Copy CSS] to use them in your code.=>अपने कोड में लगाने के लिए [Copy CSS] दबाएँ।=>உங்கள் குறியீட்டில் பயன்படுத்த [Copy CSS] அழுத்தவும்.
@passport-photo
Add a photo taken from the front, with the whole head showing.=>सामने से ली गई फ़ोटो जोड़ें, जिसमें पूरा सिर दिखे।=>முழுத் தலையும் தெரியும்படி நேராக எடுத்த படத்தைச் சேர்க்கவும்.
Choose the [Photo size] and the background colour.=>[Photo size] और बैकग्राउंड का रंग चुनें।=>[Photo size], பின்னணி நிறத்தைத் தேர்ந்தெடுக்கவும்.
Turn on [Show head guide], then zoom and drag until your face fits.=>[Show head guide] चालू करें, फिर चेहरा सही बैठने तक ज़ूम करें और खींचें।=>[Show head guide] இயக்கி, முகம் பொருந்தும் வரை பெரிதாக்கி இழுக்கவும்.
Save a [Single photo (JPG)] or the [Print sheet].=>[Single photo (JPG)] या [Print sheet] सेव करें।=>[Single photo (JPG)] அல்லது [Print sheet] சேமிக்கவும்.
@emi-calculator
Enter the [Loan amount], [Interest rate] and [Tenure].=>[Loan amount], [Interest rate] और [Tenure] भरें।=>[Loan amount], [Interest rate], [Tenure] இடவும்.
Read the [Monthly EMI] and the [Total interest].=>[Monthly EMI] और [Total interest] देखें।=>[Monthly EMI], [Total interest] பார்க்கவும்.
Look at the [Yearly breakdown], then try a shorter time to compare.=>[Yearly breakdown] देखें, फिर तुलना के लिए कम समय आज़माएँ।=>[Yearly breakdown] பார்த்து, ஒப்பிட குறைந்த காலத்தை முயலவும்.
@sip-calculator
Choose [Monthly SIP] or [Lump sum], and enter the amount.=>[Monthly SIP] या [Lump sum] चुनें, और रकम भरें।=>[Monthly SIP] அல்லது [Lump sum] தேர்ந்தெடுத்து, தொகையை இடவும்.
Set the [Expected return] and [Time period]. Add a [Yearly step-up] if you plan to raise it.=>[Expected return] और [Time period] चुनें। हर साल बढ़ाना हो तो [Yearly step-up] जोड़ें।=>[Expected return], [Time period] அமைக்கவும். ஆண்டுதோறும் உயர்த்தினால் [Yearly step-up] சேர்க்கவும்.
Read the [Future value]. It is an estimate, because real returns go up and down.=>[Future value] देखें। यह अनुमान है, क्योंकि असली रिटर्न घटते-बढ़ते हैं।=>[Future value] பார்க்கவும். உண்மையான வருமானம் ஏறி இறங்குவதால், இது ஒரு மதிப்பீடு.
@gst-calculator
Choose [Add GST] or [Remove GST], and enter the amount.=>[Add GST] या [Remove GST] चुनें, और रकम भरें।=>[Add GST] அல்லது [Remove GST] தேர்ந்தெடுத்து, தொகையை இடவும்.
Choose the [GST rate]. Turn on [Inter-state sale (IGST)] for another state.=>[GST rate] चुनें। दूसरे राज्य के लिए [Inter-state sale (IGST)] चालू करें।=>[GST rate] தேர்ந்தெடுக்கவும். வேறு மாநிலத்துக்கு [Inter-state sale (IGST)] இயக்கவும்.
Read the net amount, the tax split and the total.=>मूल रकम, टैक्स का बँटवारा और कुल देखें।=>நிகரத் தொகை, வரிப் பிரிவு, மொத்தத்தைப் பார்க்கவும்.
@income-tax-calculator
Enter your [Yearly gross income] and choose your age.=>[Yearly gross income] भरें और अपनी उम्र चुनें।=>[Yearly gross income] இட்டு, உங்கள் வயதைத் தேர்ந்தெடுக்கவும்.
Fill in your [Old regime deductions], such as HRA and home loan interest.=>[Old regime deductions] भरें, जैसे HRA और होम लोन का ब्याज।=>HRA, வீட்டுக் கடன் வட்டி போன்ற [Old regime deductions] நிரப்பவும்.
See which regime is [Best for you] and how much you save.=>देखें कि [Best for you] कौन-सी व्यवस्था है और कितनी बचत होगी।=>எந்த முறை [Best for you], எவ்வளவு சேமிப்பீர்கள் என்று பார்க்கவும்.
@fd-rd-calculator
Choose [Fixed deposit] or [Recurring deposit], and enter the amount.=>[Fixed deposit] या [Recurring deposit] चुनें, और रकम भरें।=>[Fixed deposit] அல்லது [Recurring deposit] தேர்ந்தெடுத்து, தொகையை இடவும்.
Set the interest rate, the time and the [Compounding].=>ब्याज दर, समय और [Compounding] चुनें।=>வட்டி விகிதம், காலம், [Compounding] அமைக்கவும்.
Read the [Maturity value] and the interest earned.=>[Maturity value] और मिला ब्याज देखें।=>[Maturity value], கிடைத்த வட்டியைப் பார்க்கவும்.
@salary-calculator
Enter your [CTC per year] and any bonus that is part of it.=>[CTC per year] और उसमें शामिल बोनस भरें।=>[CTC per year], அதில் அடங்கிய போனஸை இடவும்.
Check the basic salary, PF and professional tax settings.=>मूल वेतन, PF और प्रोफ़ेशनल टैक्स की सेटिंग जाँचें।=>அடிப்படைச் சம்பளம், PF, தொழில்வரி அமைப்புகளைச் சரிபார்க்கவும்.
Read your [In-hand / month], and see where the rest goes.=>[In-hand / month] देखें, और बाकी कहाँ जाता है यह भी।=>[In-hand / month] பார்த்து, மீதி எங்கே செல்கிறது என்றும் பார்க்கவும்.
@$photo
Open a photo, or press [Try a sample].=>फ़ोटो खोलें, या [Try a sample] दबाएँ।=>ஒரு படத்தைத் திறக்கவும், அல்லது [Try a sample] அழுத்தவும்.
@$savepic
Press [Save] and choose the file type and size.=>[Save] दबाएँ और फ़ाइल का प्रकार और आकार चुनें।=>[Save] அழுத்தி, கோப்பு வகையையும் அளவையும் தேர்ந்தெடுக்கவும்.
@$frame
Choose a [Frame] and a [Backdrop].=>[Frame] और [Backdrop] चुनें।=>[Frame], [Backdrop] தேர்ந்தெடுக்கவும்.
@$pdf
Open your PDF. It stays on this device.=>अपना PDF खोलें। यह इसी डिवाइस पर रहता है।=>உங்கள் PDF-ஐத் திறக்கவும். அது இந்தச் சாதனத்திலேயே இருக்கும்.
@$savepdf
Press [Save] to get the new PDF. Your own file is not changed.=>नया PDF पाने के लिए [Save] दबाएँ। आपकी अपनी फ़ाइल नहीं बदलती।=>புதிய PDF பெற [Save] அழுத்தவும். உங்கள் சொந்தக் கோப்பு மாறாது.
@$table
Open a CSV or Excel file, paste rows, or press [Try a sample].=>CSV या Excel फ़ाइल खोलें, पंक्तियाँ चिपकाएँ, या [Try a sample] दबाएँ।=>CSV அல்லது Excel கோப்பைத் திறக்கவும், வரிசைகளை ஒட்டவும், அல்லது [Try a sample] அழுத்தவும்.
@$css
Copy the code under [Code to copy].=>[Code to copy] में दिया कोड कॉपी करें।=>[Code to copy] பகுதியில் உள்ள குறியீட்டை நகலெடுக்கவும்.
`;
export type Steps = { steps: string[]; features: string[] };
const all = new Map<string, string[]>();
{
  let now: string[] = [];
  for (const line of TEXT.trim().split("\n")) {
    if (line[0] === "@") { now = []; for (const id of line.slice(1).split(" ")) all.set(id, now); }
    else now.push(line);
  }
}
/** The written steps for a tool, or null when they are made from its own settings. Button names come back between ⟦ and ⟧. */
export function stepsFor(id: string, lang: "en" | "hi" | "ta", say: (s: string) => string): Steps | null {
  const lines = all.get(id)?.flatMap((l) => (l[0] === "$" ? all.get(l) ?? [] : [l]));
  if (!lines) return null;
  const at = { en: 0, hi: 1, ta: 2 }[lang], button = (s: string) => s.replace(/\[([^\]]+)\]/g, (_, name) => `⟦${say(name)}⟧`);
  const steps: string[] = [], features: string[] = [];
  for (const l of lines) {
    const part = l.split("=>");
    if (l.startsWith("* ")) features.push(button(`${/^\* (\[[^\]]+\])/.exec(l)![1]}: `) + button(at ? part[at] : part[0].replace(/^\* \[[^\]]+\]: /, "")));
    else steps.push(button(part[at]));
  }
  return { steps, features };
}
