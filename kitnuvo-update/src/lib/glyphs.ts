// One logo per tool. Three kinds of spec:
//   IconName      a Lucide icon
//   A>B           a conversion logo (drawn as two stacked labels)
//   'Aa           a lettermark
// After editing, run `node scripts/build-icons.mjs` to refresh glyph-icons.ts.
const RAW = `
# ai
handwriting-ocr:PenLine image-to-text:ScanText remove-background:Scissors summarize:ListCollapse speech-to-text:Captions upscale-image:ImageUpscale
ai-paraphraser:Repeat2 ai-grammar-fixer:SpellCheck ai-email-writer:MailPlus ai-tone-changer:Drama ai-headline-generator:Newspaper ai-story-generator:BookOpenText
ai-assistant:BotMessageSquare ai-translator:Languages ai-sentiment:SmilePlus ai-emotion-detector:HeartPulse ai-text-classifier:Tags ai-entity-extractor:Highlighter
ai-question-answering:MessageCircleQuestionMark ai-keyword-extractor:KeyRound ai-text-similarity:Blend ai-semantic-search:TextSearch ai-image-caption:MessageSquareQuote
ai-image-classifier:ScanEye ai-object-detection:ScanSearch ai-image-tagger:Tag ai-subtitle-generator:ClosedCaption ai-sound-identifier:Ear
# voice
ai-text-to-speech:Speech voice-studio:AudioLines dialogue-maker:MessagesSquare audiobook-maker:BookHeadphones read-aloud:BookAudio video-voiceover:Clapperboard
srt-to-speech:SRT>MP3 pronunciation-guide:'ə voice-blender:Blend announcement-maker:Megaphone spelling-dictation:PencilLine voicemail-greeting:Voicemail
sleep-story:MoonStar voice-comparison:UsersRound hindi-text-to-speech:'अ world-text-to-speech:Globe speak-translation:Languages voice-enhancer:WandSparkles
teleprompter:ScrollText dictation-pad:MicVocal speaking-pace:Gauge
# student
ai-explain-simply:Baby ai-essay-outliner:ListTree ai-quiz-generator:CircleQuestionMark ai-flashcards:GalleryVerticalEnd ai-lecture-to-notes:NotebookPen flashcards:WalletCards
scientific-calculator:Calculator marks-percentage:Percent final-exam-grade:FileCheck weighted-average:Scale us-gpa-calculator:'4.0 quadratic-solver:'x² linear-equation-solver:'x=y
matrix-calculator:Grid3x3 fraction-calculator:'½ lcm-hcf-calculator:Divide prime-factorization:TreePine permutation-combination:'nCr probability-calculator:Dices percentage-error:CircleAlert
significant-figures:'0.01 triangle-calculator:TriangleRight area-calculator:Square volume-calculator:Box sequence-calculator:'aₙ z-score-calculator:ChartSpline ohms-law-calculator:'Ω
kinematics-calculator:Rocket periodic-table-lookup:Atom molar-mass-calculator:FlaskConical cgpa-calculator:GraduationCap attendance-planner:CalendarCheck2 timetable-maker:CalendarDays
citation-generator:Quote study-planner:CalendarClock
# social
ai-caption-writer:PenTool ai-image-to-hashtags:Hash social-image-resizer:Scaling hashtag-generator:'## thread-splitter:Spool fancy-text-generator:Sparkles bold-text:Bold italic-text:Italic
bold-italic-text:'BI sans-bold-text:'Aa cursive-text:'𝒜 gothic-text:'𝔊 double-struck-text:'𝔻 monospace-text:'𝚖 bubble-text:'Ⓑ squared-text:'🄰 black-squared-text:SquareAsterisk
small-caps-text:ALargeSmall upside-down-text:FlipVertical2 strikethrough-text:Strikethrough underline-text:Underline vaporwave-text:Waves character-limit-checker:Gauge instagram-line-breaks:CornerDownLeft
youtube-tag-generator:TagsIcon youtube-chapters:ListVideo whatsapp-link:MessageCircle utm-builder:Link2 extract-hashtags:'#↗ bio-generator:IdCard youtube-thumbnail-resizer:'16:9
instagram-post-resizer:'1:1 instagram-story-resizer:'9:16 whatsapp-dp-resizer:CircleUserRound linkedin-banner-resizer:'4:1 x-header-resizer:'3:1 facebook-cover-resizer:RectangleHorizontal youtube-banner-resizer:Tv
social-image-maker:LayoutTemplate og-image:AppWindow profile-picture-maker:UserRoundCheck caption-formatter:TextQuote extract-mentions:AtSign
# business
ai-cover-letter:FileUser ai-product-description:PackageOpen ai-action-items:ListTodo percentage-calculator:Percent invoice-generator:ReceiptText simple-interest:'SI compound-interest:TrendingUp
ppf-calculator:'PPF epf-calculator:'EPF nps-calculator:'NPS hra-calculator:House gratuity-calculator:HandCoins retirement-calculator:Armchair inflation-calculator:Flame cagr-calculator:ChartNoAxesCombined
roi-calculator:Target break-even-calculator:Scale discount-calculator:BadgePercent bill-split-calculator:Split sales-tax-calculator:Landmark depreciation-calculator:TrendingDown hourly-salary-calculator:Clock
freelance-rate-calculator:Laptop sukanya-samriddhi-calculator:Flower2 swp-calculator:ArrowDownToLine loan-prepayment-calculator:FastForward rent-vs-buy-calculator:KeySquare stock-average-calculator:ChartCandlestick
capital-gains-calculator:ChartColumnIncreasing budget-planner:ChartPie savings-goal-calculator:PiggyBank gold-price-calculator:Gem credit-card-interest:CreditCard emi-calculator:'EMI sip-calculator:Sprout
gst-calculator:'GST income-tax-calculator:'₹? fd-rd-calculator:Vault salary-calculator:Banknote
receipt-generator:Receipt quotation-generator:FileText simple-bill:Newspaper expense-report:Wallet packing-slip:Package purchase-order:ShoppingCart proforma-invoice:FileClock credit-note:Undo2 timesheet-invoice:Timer
profit-margin:CirclePercent markup-calculator:ArrowUpNarrowWide commission-calculator:Handshake revenue-calculator:ChartNoAxesColumnIncreasing roas-calculator:Megaphone conversion-rate:Funnel ctr-calculator:MousePointerClick
cpm-calculator:'CPM cpc-calculator:'CPC rule-of-72:'72
# developer
ai-code-explainer:MessageSquareCode ai-code-commenter:SquareSlash ai-regex-generator:Regex ai-commit-message:GitCommitHorizontal ai-sql-explainer:DatabaseZap json-formatter:Braces sql-formatter:Database jwt-decoder:Ticket
base64:'64 url-encode:'%20 timestamp-converter:Clock number-base-converter:Binary html-entities:'&; markdown-to-html:MD>HTML css-minifier:'CSS text-to-unicode-escape:'\\u json-minify:Minimize2 json-validator:FileCheck2
json-to-yaml:JSON>YAML yaml-to-json:YAML>JSON json-to-xml:JSON>XML xml-to-json:XML>JSON xml-formatter:CodeXml html-formatter:Code html-minifier:Shrink js-minifier:'JS css-beautifier:Paintbrush json-to-typescript:JSON>TS
json-sort-keys:ArrowDownAZ json-path:Route string-escaper:'\\" base32:'32 base58:'58 url-parser:Link query-string-json:'?= user-agent-parser:MonitorSmartphone curl-to-fetch:CURL>JS http-status-codes:'404 mime-type-lookup:FileType
chmod-calculator:'755 line-endings:WrapText html-to-markdown:HTML>MD sql-minify:DatabaseBackup gitignore-generator:FileX env-to-json:ENV>JSON meta-tag-generator:Tags robots-txt-generator:Bot sitemap-generator:Network
json-diff:GitCompareArrows semver-compare:'v1.2 subnet-calculator:'/24 regex-escape:Slash fake-api-json:ServerCog regex-tester:Asterisk cron-explainer:AlarmClock api-tester:Send
nano-id:Fingerprint browser-info:Globe keyboard-inspector:Keyboard http-headers:PanelTop git-commands:GitBranch ascii-table:Table2 regex-patterns:Library regex-split:SquareSplitHorizontal regex-extract:Pickaxe
http-code-generator:Terminal url-cleaner:BrushCleaning branch-name:GitBranchPlus commit-builder:GitCommitVertical github-url-parser:GitFork sql-in-clause:'IN() subnet-splitter:Split ip-range-to-cidr:IP>CIDR ipv6-calculator:'v6
ip-converter:'IP code-to-image:ImagePlay ssh-key-generator:SquareTerminal unicode-inspector:'U+ text-to-octal:'0o7 playground:FlaskRound css-playground:SwatchBook js-playground:Zap
# images
ai-depth-map:Layers exam-photo-resizer:Contact compress-image:Shrink resize-image:Scaling convert-image:RefreshCw rotate-image:RotateCw crop-image:Crop image-filters:SlidersHorizontal watermark-image:Stamp favicon-generator:Star
jpg-to-png:JPG>PNG png-to-jpg:PNG>JPG webp-to-jpg:WEBP>JPG webp-to-png:WEBP>PNG jpg-to-webp:JPG>WEBP png-to-webp:PNG>WEBP gif-to-png:GIF>PNG gif-to-jpg:GIF>JPG bmp-to-jpg:BMP>JPG bmp-to-png:BMP>PNG avif-to-jpg:AVIF>JPG
avif-to-png:AVIF>PNG svg-to-png:SVG>PNG svg-to-jpg:SVG>JPG png-to-ico:PNG>ICO jpg-to-ico:JPG>ICO png-to-bmp:PNG>BMP jpg-to-bmp:JPG>BMP heic-to-jpg:HEIC>JPG heic-to-png:HEIC>PNG
flip-image:FlipHorizontal2 black-and-white:Contrast round-corners:SquareRoundCorner circle-crop:CircleDashed add-border:Frame make-square:Square pixelate-image:Grid2x2 sharpen-image:Focus image-to-sketch:Pencil emboss-image:Mountain
posterize-image:SwatchBook duotone-image:Blend vignette-image:Aperture noise-reduction:Sparkle glitch-effect:Zap white-to-transparent:Eraser image-collage:LayoutDashboard combine-images:Columns2 split-image-grid:Grid3x3
meme-generator:Laugh add-text-to-image:TypeOutline image-to-ascii:'@#. image-info:Info compare-images:SquareSplitHorizontal change-dpi:'DPI image-to-base64:IMG>64 base64-to-image:64>IMG passport-photo:BookUser
photo-editor:Wand screenshot-studio:Camera batch-image-processor:Images blur-redact:EyeOff object-remover:Bandage sepia-image:Coffee invert-image:SunMoon blur-image:Droplets hue-shift-image:Rainbow gamma-image:SunMedium
solarize-image:Sunrise threshold-image:CircleDot edge-detection:Radar halftone-image:Grip colorize-image:PaintBucket film-grain:Film image-color-blindness:Glasses image-viewer:Eye browser-mockup:AppWindow macos-window-frame:Command
windows-window-frame:Grid2x2Check phone-mockup:Smartphone laptop-mockup:Laptop text-favicon:'A app-icon-generator:AppWindowMac signature-extractor:Signature green-screen-remover:Clapperboard sprite-sheet-generator:Gamepad2
batch-crop-ratio:Proportions stitch-screenshots:GalleryVertical image-caption:Captions
# pdf
ai-ask-pdf:MessageCircleQuestionMark merge-pdf:Combine split-pdf:Scissors compress-pdf:FileArchive pdf-to-word:PDF>DOC images-to-pdf:IMG>PDF pdf-to-images:PDF>IMG pdf-to-text:PDF>TXT text-to-pdf:TXT>PDF rotate-pdf:RotateCwSquare
pdf-page-numbers:FileDigit pdf-delete-pages:Trash2 pdf-reorder:ArrowUpDown pdf-metadata:FilePenLine pdf-to-jpg:PDF>JPG pdf-to-png:PDF>PNG pdf-to-webp:PDF>WEBP jpg-to-pdf:JPG>PDF png-to-pdf:PNG>PDF webp-to-pdf:WEBP>PDF
pdf-to-markdown:PDF>MD pdf-to-html:PDF>HTML pdf-to-excel:PDF>XLS markdown-to-pdf:MD>PDF csv-to-pdf:CSV>PDF html-to-pdf:HTML>PDF word-to-pdf:DOC>PDF powerpoint-to-pdf:PPT>PDF excel-to-pdf:XLS>PDF
pdf-extract-odd-even:'1·3·5 pdf-insert-blank:FilePlus pdf-duplicate-pages:CopyPlus pdf-split-every:Rows3 pdf-interleave:Shuffle pdf-split-halves:Columns2 crop-pdf:Crop resize-pdf-pages:Scaling pdf-n-up:LayoutGrid
pdf-add-margins:SquareDashed pdf-header-footer:PanelTopBottomDashed pdf-bates-numbering:'00123 pdf-background-color:PaintRoller pdf-add-image:ImagePlus pdf-qr-stamp:QrCode flatten-pdf:Layers2 remove-pdf-annotations:MessageSquareX
pdf-form-filler:TextCursorInput pdf-info:FileQuestionMark pdf-word-count:WholeWord search-pdf:FileSearch compare-pdf:FileDiff extract-pdf-links:Link pdf-text-by-page:BookOpenText pdf-long-image:GalleryVertical
pdf-contact-sheet:Grid3x3 pdf-grayscale:Contrast pdf-dark-mode:Moon redact-pdf:RectangleEllipsis
pdf-studio:FilePen pdf-viewer:BookOpen pdf-annotator:Highlighter sign-pdf:Signature pdf-organizer:LayoutDashboard protect-pdf:Lock unlock-pdf:LockOpen change-pdf-password:KeyRound restrict-pdf:ShieldBan pdf-booklet:BookCopy
extract-pdf-images:Images remove-pdf-watermark:Droplet pdf-add-date:CalendarPlus pdf-fonts:CaseSensitive pdf-attachments:Paperclip pdf-structure:ListTree pdf-version:'1.7 pdf-page-sizes:RulerDimensionLine pdf-size-analyzer:ChartPie
pdf-presentation:Presentation
# design
palette-from-image:Pipette color-converter:Palette contrast-checker:Contrast gradient-generator:Blend box-shadow-generator:Layers2 squircle-generator:Squircle glassmorphism-generator:GlassWater neumorphism-generator:CircleDot
color-name-finder:Tag tints-shades-generator:SunDim color-harmony:Snowflake random-color-generator:Dices hex-to-rgb:HEX>RGB rgb-to-hex:RGB>HEX color-mixer:TestTubeDiagonal tailwind-color-scale:Wind color-blindness-simulator:Glasses
fluid-type-generator:AArrowUp type-scale-generator:Baseline aspect-ratio-calculator:Proportions px-to-rem:PX>REM svg-optimizer:PenTool svg-to-css:SVG>CSS placeholder-image:ImageOff pattern-generator:Grid3x3 wave-generator:Waves
blob-generator:Cloud text-icon-generator:'Aa css-button-generator:RectangleHorizontal gradient-text-generator:TypeOutline css-triangle-generator:Triangle palette-generator:SwatchBook
font-pairing:'Ag font-preview:CaseSensitive svg-viewer:Spline text-shadow:'T border-radius:SquareRoundCorner neo-brutalism:SquareStack spacing-scale:RulerDimensionLine golden-ratio:'φ viewport-units:'vw mesh-gradient:Orbit
background-generator:Wallpaper noise-texture:Sparkles print-dpi:Printer
# security
strip-metadata:EyeOff password-generator:RectangleEllipsis hash-generator:Hash encrypt-text:MessageSquareLock password-strength:ShieldCheck encrypt-file:FileLock decrypt-file:FileKey hmac-generator:Stamp totp-generator:'2FA
passphrase-generator:WholeWord pin-generator:'1234 api-key-generator:KeyRound rsa-key-generator:'RSA jwt-generator:Tickets hash-identifier:Fingerprint caesar-cipher:'A→D vigenere-cipher:TableProperties atbash-cipher:'A↔Z
steganography:VenetianMask phishing-link-checker:Fish email-header-analyzer:MailSearch data-redactor:Eraser ssl-certificate-decoder:BadgeCheck uuid-decoder:ScanBarcode password-list-generator:ListOrdered token-inspector:ScanSearch
random-bytes:Binary
# text
word-counter:LetterText case-converter:CaseUpper clean-lines:ListFilter text-diff:Diff find-replace:Replace lorem-ipsum:Pilcrow slugify:Link reverse-text:Undo2 remove-accents:'é remove-punctuation:'.,! remove-numbers:'1̶2̶ remove-emojis:Annoyed
remove-extra-spaces:Space remove-line-breaks:CornerDownLeft remove-html-tags:CodeXml remove-zero-width:Ghost smart-quotes:Quote add-line-numbers:ListOrdered add-prefix-suffix:TextCursorInput sort-by-length:ArrowDownWideNarrow
shuffle-lines:Shuffle random-picker:Ticket text-repeater:Repeat join-lines:Merge split-to-lines:Rows4 wrap-text:WrapText tabs-spaces:IndentIncrease extract-emails:Mails extract-urls:ExternalLink extract-numbers:'123
extract-phone-numbers:Phone word-frequency:ChartBarDecreasing character-frequency:ChartColumn readability-score:BookOpenCheck duplicate-words:Copy rot13:'R13 morse-code:'·–· text-to-binary:TXT>01 text-to-hex:TXT>HEX
nato-phonetic:RadioTower pig-latin:PiggyBank palindrome-checker:ArrowLeftRight anagram-checker:Puzzle bullet-list-maker:List
markdown-editor:FilePenLine latex-editor:Sigma markdown-formatter:Heading markdown-toc:TableOfContents markdown-links:Link2 repeated-phrases:Repeat2 whitespace-visualizer:Eye fancy-to-plain:Eraser
# data
csv-to-json:CSV>JSON json-to-csv:JSON>CSV csv-to-sql:CSV>SQL csv-viewer:Table csv-to-markdown:CSV>MD csv-to-html-table:CSV>HTML csv-sort:ArrowDownAZ csv-filter:Funnel csv-dedupe:CopyX csv-columns:Columns3 csv-transpose:ArrowRightLeft
csv-delimiter:SeparatorVertical csv-group-by:Group csv-column-stats:ChartColumn csv-remove-empty:BrushCleaning csv-sample:Dices json-to-table:TableProperties json-flatten:FoldVertical jsonl-json:JSONL>JSON sql-insert-to-csv:SQL>CSV
mock-data-csv:Drama statistics-calculator:Sigma correlation-calculator:ChartScatter excel-to-csv:XLS>CSV excel-to-json:XLS>JSON csv-to-excel:CSV>XLS json-to-excel:JSON>XLS merge-csv:TableCellsMerge split-csv:TableCellsSplit
vcf-to-csv:VCF>CSV csv-to-vcf:CSV>VCF text-to-sql:DatabaseZap
csv-studio:Sheet json-studio:FileBraces csv-analyzer:Microscope csv-charts:ChartNoAxesCombined csv-validator:ListChecks csv-split-column:SquareSplitHorizontal csv-merge-columns:Merge json-viewer:ListTree json-schema-generator:Shapes
json-to-sql:JSON>SQL percentile-calculator:'P95
# files
compress-any:Minimize zip-files:FolderArchive unzip:PackageOpen file-checksum:FileCheck2 bulk-rename:FilePenLine file-to-base64:FILE>64 base64-to-file:64>FILE hex-viewer:'0xF file-type-detector:FileQuestionMark file-splitter:Split file-joiner:Combine
zip-inspector:FolderSearch gzip-compress:'.gz tar-extract:PackageMinus tar-create:PackagePlus text-encoding-converter:'UTF compare-files:FileDiff duplicate-file-finder:Files file-list-to-csv:FolderTree code-line-counter:FileCodeCorner
merge-text-files:FilePlus2 split-text-file:FileMinus2 change-file-extension:FileType2 file-size-converter:HardDrive download-time-calculator:Download file-inspector:FileSearch folder-overview:FolderOpen
# utilities
qr-generator:QrCode uuid-generator:Fingerprint unit-converter:Ruler age-calculator:Cake number-to-words:123>ABC roman-numerals:'XIV cm-to-inches:CM>IN inches-to-cm:IN>CM kg-to-lbs:KG>LB lbs-to-kg:LB>KG km-to-miles:KM>MI
miles-to-km:MI>KM feet-to-meters:FT>M meters-to-feet:M>FT celsius-to-fahrenheit:°C>°F fahrenheit-to-celsius:°F>°C acres-to-cents:ACRE>CENT cents-to-sqft:CENT>FT² sqft-to-sqm:FT²>M² sqm-to-sqft:M²>FT² hectares-to-acres:HA>ACRE
gaj-to-sqft:GAJ>FT² liters-to-gallons:L>GAL gallons-to-liters:GAL>L ml-to-cups:ML>CUP grams-to-ounces:G>OZ mb-to-gb:MB>GB gb-to-mb:GB>MB kmph-to-mph:KMH>MPH mph-to-kmph:MPH>KMH height-converter:RulerDimensionLine
time-zone-converter:Earth date-calculator:CalendarDays working-days-calculator:BriefcaseBusiness week-number:'W52 countdown-calculator:Hourglass random-number-generator:Shuffle dice-roller:Dice5 coin-flip:Coins team-generator:Users
fuel-cost-calculator:Fuel speed-distance-time:Gauge unit-price-calculator:ShoppingBasket time-duration-calculator:Clock4 shoe-size-converter:Footprints bmi-calculator:Weight calorie-calculator:Apple water-intake-calculator:Droplet
ideal-weight-calculator:PersonStanding body-fat-calculator:HeartPulse credit-card-validator:CreditCard aadhaar-validator:IdCard pan-validator:'PAN gstin-validator:'GST ifsc-validator:Landmark iban-validator:'IBAN isbn-validator:BookMarked
email-validator:MailCheck vehicle-number-validator:Car
qr-scanner:ScanQrCode wifi-qr:Wifi contact-qr:Contact barcode-generator:Barcode ean13-barcode:'EAN upca-barcode:'UPC stopwatch:Timer countdown-timer:AlarmClock pomodoro-timer:Coffee world-clock:Globe resolution-calculator:Monitor
prime-checker:'7 factorial-calculator:'n! logarithm-calculator:'log exponent-root-calculator:Radical modulo-calculator:'mod random-names:UserRoundPlus electricity-cost:Plug running-pace:Rabbit relative-time:History
# media
media-info:Info srt-to-vtt:SRT>VTT vtt-to-srt:VTT>SRT subtitle-shift:TimerReset subtitle-fps-converter:'fps subtitle-to-text:SRT>TXT text-to-srt:TXT>SRT timecode-converter:'0:00 video-file-size-calculator:HardDrive
audio-file-size-calculator:Headphones media-duration-total:Sigma exif-viewer:Aperture gif-to-mp4:GIF>MP4 gif-to-webm:GIF>WEBM compress-gif:Shrink gif-speed:Gauge reverse-gif:Rewind resize-gif:Scaling webp-to-gif:WEBP>GIF
gif-to-frames:GalleryHorizontalEnd images-to-video:IMG>MP4 images-to-gif:IMG>GIF audio-to-video:MP3>MP4 screen-recorder:ScreenShare webcam-recorder:Video voice-recorder:Mic webcam-photo:Camera
# video
video-frames:Film mp4-to-webm:MP4>WEBM webm-to-mp4:WEBM>MP4 mov-to-mp4:MOV>MP4 avi-to-mp4:AVI>MP4 mkv-to-mp4:MKV>MP4 wmv-to-mp4:WMV>MP4 flv-to-mp4:FLV>MP4 3gp-to-mp4:3GP>MP4 mp4-to-mov:MP4>MOV mp4-to-mkv:MP4>MKV mp4-to-avi:MP4>AVI
video-converter:RefreshCw compress-video:Shrink trim-video:Scissors mute-video:VolumeX rotate-video:RotateCw flip-video:FlipHorizontal2 resize-video:Scaling crop-video:Crop video-speed:FastForward reverse-video:Rewind loop-video:Repeat
boomerang-video:Infinity video-to-gif:MP4>GIF video-to-webp:MP4>WEBP video-to-mp3:MP4>MP3 extract-audio:AudioLines change-video-fps:'fps vertical-video:Smartphone video-grayscale:Contrast video-color-adjust:SlidersHorizontal
video-denoise:Sparkles video-timelapse:Timer video-fade:SunDim video-blur:Droplets video-volume:Volume2 video-thumbnail:Image merge-videos:Combine add-audio-to-video:Music4 watermark-video:Stamp split-video:SquareSplitHorizontal
# audio
audio-to-wav:ANY>WAV audio-trimmer:Scissors audio-volume:Volume2 audio-speed:FastForward wav-to-mp3:WAV>MP3 m4a-to-mp3:M4A>MP3 ogg-to-mp3:OGG>MP3 flac-to-mp3:FLAC>MP3 aac-to-mp3:AAC>MP3 opus-to-mp3:OPUS>MP3 wma-to-mp3:WMA>MP3
webm-to-mp3:WEBM>MP3 mp3-to-wav:MP3>WAV mp3-to-ogg:MP3>OGG mp3-to-m4a:MP3>M4A wav-to-flac:WAV>FLAC flac-to-wav:FLAC>WAV m4a-to-wav:M4A>WAV mp3-to-flac:MP3>FLAC audio-converter:RefreshCw compress-audio:Shrink audio-fade:Spline
remove-silence:VolumeOff stereo-to-mono:'1ch bass-boost:Speaker audio-equalizer:SlidersVertical audio-echo:Radio pitch-shifter:Music2 voice-changer:Drama audio-noise-reduction:Sparkles 8d-audio:'8D vocal-remover:MicOff
normalize-audio:AlignVerticalSpaceAround reverse-audio:Rewind audio-compressor:FoldVertical add-silence:Pause change-sample-rate:'kHz ringtone-maker:BellRing loop-audio:Repeat audio-joiner:Combine split-audio:SquareSplitHorizontal
tone-generator:AudioWaveform white-noise-generator:CloudRain binaural-beats:Headphones metronome-track:Metronome dtmf-tones:Grip audio-waveform-image:AudioLines audio-spectrogram:ChartNoAxesColumn bpm-detector:HeartPulse
frequency-sweep:Activity audio-tempo:Gauge
`;

export const GLYPHS: Record<string, string> = Object.fromEntries(
  RAW.split("\n")
    .filter((l) => l && !l.startsWith("#"))
    .flatMap((l) => l.trim().split(/\s+/))
    .map((p) => [p.slice(0, p.indexOf(":")), p.slice(p.indexOf(":") + 1)]),
);
