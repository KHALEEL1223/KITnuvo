// One logo per tool. Three kinds of spec:
//   icon-name     a Phosphor icon (drawn in two colours)
//   A>B           a conversion logo (drawn as two stacked labels)
//   'Aa           a lettermark
// After editing, run `node scripts/build-icons.mjs` to refresh glyph-paths.ts.
const RAW = `
# ai
handwriting-ocr:pencil-simple-line image-to-text:textbox remove-background:scissors summarize:article-medium speech-to-text:subtitles upscale-image:arrows-out
ai-paraphraser:repeat-once ai-grammar-fixer:check-fat ai-email-writer:envelope-simple ai-tone-changer:mask-happy ai-headline-generator:newspaper ai-story-generator:book-open-text
ai-assistant:robot ai-translator:translate ai-sentiment:smiley ai-emotion-detector:heartbeat ai-text-classifier:tag-chevron ai-entity-extractor:highlighter
ai-question-answering:chat-circle-dots ai-keyword-extractor:key ai-text-similarity:intersect ai-semantic-search:list-magnifying-glass ai-image-caption:chat-text
ai-image-classifier:eye ai-object-detection:user-focus ai-image-tagger:tag ai-subtitle-generator:closed-captioning ai-sound-identifier:ear
# voice
ai-text-to-speech:user-sound voice-studio:waveform dialogue-maker:chats audiobook-maker:headphones read-aloud:book-open-text video-voiceover:film-reel
srt-to-speech:SRT>MP3 pronunciation-guide:'ə voice-blender:intersect announcement-maker:megaphone spelling-dictation:pencil-circle voicemail-greeting:voicemail
sleep-story:moon-stars voice-comparison:users-three hindi-text-to-speech:'अ world-text-to-speech:globe speak-translation:translate voice-enhancer:magic-wand
teleprompter:scroll dictation-pad:microphone-stage speaking-pace:gauge
# student
ai-explain-simply:baby ai-essay-outliner:tree-view ai-quiz-generator:question ai-flashcards:cards-three ai-lecture-to-notes:notebook flashcards:cards
scientific-calculator:calculator marks-percentage:percent final-exam-grade:exam weighted-average:scales us-gpa-calculator:'4.0 quadratic-solver:'x² linear-equation-solver:'x=y
matrix-calculator:grid-nine fraction-calculator:'½ lcm-hcf-calculator:divide prime-factorization:tree-evergreen permutation-combination:'nCr probability-calculator:dice-three percentage-error:warning-circle
significant-figures:'0.01 triangle-calculator:angle area-calculator:square volume-calculator:cube sequence-calculator:'aₙ z-score-calculator:chart-line ohms-law-calculator:'Ω
kinematics-calculator:rocket periodic-table-lookup:atom molar-mass-calculator:flask whiteboard:tree-structure study-room:cards cgpa-calculator:graduation-cap attendance-planner:calendar-check timetable-maker:calendar-dots
citation-generator:quotes study-planner:calendar-star
# social
ai-caption-writer:pen-nib ai-image-to-hashtags:hash social-image-resizer:arrows-out-simple hashtag-generator:'## thread-splitter:yarn fancy-text-generator:sparkle bold-text:text-b italic-text:text-italic
bold-italic-text:'BI sans-bold-text:'Aa cursive-text:'𝒜 gothic-text:'𝔊 double-struck-text:'𝔻 monospace-text:'𝚖 bubble-text:'Ⓑ squared-text:'🄰 black-squared-text:number-square-zero
small-caps-text:text-aa upside-down-text:flip-vertical strikethrough-text:text-strikethrough underline-text:text-underline vaporwave-text:waves character-limit-checker:gauge instagram-line-breaks:key-return
youtube-tag-generator:tag-simple youtube-chapters:playlist whatsapp-link:chat-circle utm-builder:link-simple extract-hashtags:'#↗ bio-generator:identification-card youtube-thumbnail-resizer:'16:9
instagram-post-resizer:'1:1 instagram-story-resizer:'9:16 whatsapp-dp-resizer:user-circle linkedin-banner-resizer:'4:1 x-header-resizer:'3:1 facebook-cover-resizer:rectangle youtube-banner-resizer:television
social-image-maker:layout og-image:browser profile-picture-maker:user-circle-check caption-formatter:text-align-left extract-mentions:at
# business
ai-cover-letter:user-list ai-product-description:box-arrow-up ai-action-items:check-square-offset percentage-calculator:percent invoice-generator:invoice simple-interest:'SI compound-interest:trend-up
ppf-calculator:'PPF epf-calculator:'EPF nps-calculator:'NPS hra-calculator:house gratuity-calculator:hand-coins retirement-calculator:armchair inflation-calculator:flame cagr-calculator:presentation-chart
roi-calculator:target break-even-calculator:scales discount-calculator:seal-percent bill-split-calculator:arrows-split sales-tax-calculator:bank depreciation-calculator:trend-down hourly-salary-calculator:clock
freelance-rate-calculator:laptop sukanya-samriddhi-calculator:flower swp-calculator:arrow-line-down loan-prepayment-calculator:fast-forward rent-vs-buy-calculator:key stock-average-calculator:chart-line
capital-gains-calculator:chart-line-up budget-planner:chart-pie-slice savings-goal-calculator:piggy-bank gold-price-calculator:coins credit-card-interest:credit-card emi-calculator:'EMI sip-calculator:plant
gst-calculator:'GST income-tax-calculator:'₹? fd-rd-calculator:vault salary-calculator:money
receipt-generator:receipt quotation-generator:file-text simple-bill:newspaper expense-report:wallet packing-slip:package purchase-order:shopping-cart proforma-invoice:file-dotted credit-note:arrow-u-up-left timesheet-invoice:timer
profit-margin:chart-donut markup-calculator:tag commission-calculator:handshake revenue-calculator:cash-register roas-calculator:megaphone conversion-rate:funnel ctr-calculator:cursor-click
cpm-calculator:'CPM cpc-calculator:'CPC rule-of-72:'72
# developer
ai-code-explainer:code-block ai-code-commenter:note ai-regex-generator:magic-wand ai-commit-message:git-commit ai-sql-explainer:database json-formatter:brackets-curly sql-formatter:cylinder jwt-decoder:ticket
base64:'64 url-encode:'%20 timestamp-converter:clock number-base-converter:binary html-entities:'&; markdown-to-html:MD>HTML css-minifier:'CSS text-to-unicode-escape:'\\u json-minify:arrows-in-simple json-validator:seal-check
json-to-yaml:JSON>YAML yaml-to-json:YAML>JSON json-to-xml:JSON>XML xml-to-json:XML>JSON xml-formatter:brackets-angle html-formatter:code html-minifier:arrows-in-cardinal js-minifier:'JS css-beautifier:paint-brush json-to-typescript:JSON>TS
json-sort-keys:sort-ascending json-path:path string-escaper:'\\" base32:'32 base58:'58 url-parser:link query-string-json:'?= user-agent-parser:devices curl-to-fetch:CURL>JS http-status-codes:'404 mime-type-lookup:file-dotted
chmod-calculator:'755 line-endings:arrow-u-down-left html-to-markdown:HTML>MD sql-minify:arrows-in-simple gitignore-generator:file-x env-to-json:ENV>JSON meta-tag-generator:tag-chevron robots-txt-generator:robot sitemap-generator:network
json-diff:git-diff semver-compare:'v1.2 subnet-calculator:'/24 regex-escape:line-segment fake-api-json:hard-drives regex-tester:asterisk cron-explainer:alarm api-tester:paper-plane-tilt
nano-id:fingerprint browser-info:compass keyboard-inspector:keyboard http-headers:browsers git-commands:git-branch ascii-table:table regex-patterns:books regex-split:square-split-horizontal regex-extract:shovel
http-code-generator:terminal url-cleaner:broom branch-name:git-merge commit-builder:git-pull-request github-url-parser:git-fork sql-in-clause:'IN() subnet-splitter:arrows-split ip-range-to-cidr:IP>CIDR ipv6-calculator:'v6
ip-converter:'IP code-to-image:image-square ssh-key-generator:terminal-window unicode-inspector:'U+ text-to-octal:'0o7 playground:flask css-playground:swatches js-playground:lightning
# images
ai-depth-map:stack exam-photo-resizer:identification-badge compress-image:arrows-in-cardinal resize-image:arrows-out-simple convert-image:arrows-clockwise rotate-image:arrow-clockwise crop-image:crop image-filters:sliders-horizontal watermark-image:stamp favicon-generator:star
jpg-to-png:JPG>PNG png-to-jpg:PNG>JPG webp-to-jpg:WEBP>JPG webp-to-png:WEBP>PNG jpg-to-webp:JPG>WEBP png-to-webp:PNG>WEBP gif-to-png:GIF>PNG gif-to-jpg:GIF>JPG bmp-to-jpg:BMP>JPG bmp-to-png:BMP>PNG avif-to-jpg:AVIF>JPG
avif-to-png:AVIF>PNG svg-to-png:SVG>PNG svg-to-jpg:SVG>JPG png-to-ico:PNG>ICO jpg-to-ico:JPG>ICO png-to-bmp:PNG>BMP jpg-to-bmp:JPG>BMP heic-to-jpg:HEIC>JPG heic-to-png:HEIC>PNG
flip-image:flip-horizontal black-and-white:circle-half round-corners:corners-out circle-crop:circle-dashed add-border:frame-corners make-square:square pixelate-image:checkerboard sharpen-image:crosshair image-to-sketch:pencil emboss-image:mountains
posterize-image:swatches duotone-image:intersect vignette-image:aperture noise-reduction:sparkle glitch-effect:lightning white-to-transparent:eraser image-collage:layout combine-images:square-split-horizontal split-image-grid:grid-nine
meme-generator:smiley-wink add-text-to-image:text-t image-to-ascii:'@#. image-info:info compare-images:slideshow change-dpi:'DPI image-to-base64:IMG>64 base64-to-image:64>IMG passport-photo:user-rectangle
studio:pencil-ruler video-editor:film-slate photo-editor:magic-wand screenshot-studio:camera batch-image-processor:images blur-redact:eye-slash object-remover:bandaids sepia-image:coffee invert-image:yin-yang blur-image:drop-half-bottom hue-shift-image:rainbow gamma-image:sun
solarize-image:sun-horizon threshold-image:radio-button edge-detection:target halftone-image:dots-nine colorize-image:paint-bucket film-grain:film-strip image-color-blindness:eyeglasses image-viewer:eye browser-mockup:browser macos-window-frame:command
windows-window-frame:squares-four phone-mockup:device-mobile laptop-mockup:laptop text-favicon:'A app-icon-generator:app-store-logo signature-extractor:signature green-screen-remover:film-slate sprite-sheet-generator:game-controller
batch-crop-ratio:resize stitch-screenshots:rows image-caption:subtitles
# pdf
ai-ask-pdf:chat-circle-dots merge-pdf:unite split-pdf:scissors compress-pdf:file-archive pdf-to-word:PDF>DOC images-to-pdf:IMG>PDF pdf-to-images:PDF>IMG pdf-to-text:PDF>TXT text-to-pdf:TXT>PDF rotate-pdf:arrow-clockwise
pdf-page-numbers:number-square-one pdf-delete-pages:trash pdf-reorder:arrows-down-up pdf-metadata:pencil-line pdf-to-jpg:PDF>JPG pdf-to-png:PDF>PNG pdf-to-webp:PDF>WEBP jpg-to-pdf:JPG>PDF png-to-pdf:PNG>PDF webp-to-pdf:WEBP>PDF
pdf-to-markdown:PDF>MD pdf-to-html:PDF>HTML pdf-to-excel:PDF>XLS markdown-to-pdf:MD>PDF csv-to-pdf:CSV>PDF html-to-pdf:HTML>PDF word-to-pdf:DOC>PDF powerpoint-to-pdf:PPT>PDF excel-to-pdf:XLS>PDF
pdf-extract-odd-even:'1·3·5 pdf-insert-blank:file-plus pdf-duplicate-pages:copy pdf-split-every:rows pdf-interleave:shuffle pdf-split-halves:square-split-horizontal crop-pdf:crop resize-pdf-pages:arrows-out-simple pdf-n-up:squares-four
pdf-add-margins:selection pdf-header-footer:notepad pdf-bates-numbering:'00123 pdf-background-color:paint-roller pdf-add-image:image-square pdf-qr-stamp:qr-code flatten-pdf:stack-simple remove-pdf-annotations:chat-slash
pdf-form-filler:cursor-text pdf-info:seal-question pdf-word-count:number-circle-seven search-pdf:file-magnifying-glass compare-pdf:git-diff extract-pdf-links:link pdf-text-by-page:book-open-text pdf-long-image:scroll
pdf-contact-sheet:grid-nine pdf-grayscale:circle-half pdf-dark-mode:moon redact-pdf:password
pdf-studio:note-pencil pdf-viewer:book-open pdf-annotator:highlighter sign-pdf:signature pdf-organizer:layout protect-pdf:lock unlock-pdf:lock-open change-pdf-password:key restrict-pdf:shield-slash pdf-booklet:books
extract-pdf-images:images remove-pdf-watermark:drop pdf-add-date:calendar-plus pdf-fonts:text-aa pdf-attachments:paperclip pdf-structure:tree-view pdf-version:'1.7 pdf-page-sizes:pencil-ruler pdf-size-analyzer:chart-pie-slice
pdf-presentation:presentation
# design
palette-from-image:eyedropper color-converter:palette contrast-checker:circle-half gradient-generator:gradient box-shadow-generator:stack-simple squircle-generator:app-window glassmorphism-generator:drop-half neumorphism-generator:radio-button
color-name-finder:tag tints-shades-generator:sun-dim color-harmony:snowflake random-color-generator:dice-three hex-to-rgb:HEX>RGB rgb-to-hex:RGB>HEX color-mixer:test-tube tailwind-color-scale:wind color-blindness-simulator:eyeglasses
fluid-type-generator:text-aa type-scale-generator:text-a-underline aspect-ratio-calculator:resize px-to-rem:PX>REM svg-optimizer:pen-nib svg-to-css:SVG>CSS placeholder-image:placeholder pattern-generator:grid-nine wave-generator:waves
blob-generator:cloud text-icon-generator:'Aa css-button-generator:rectangle gradient-text-generator:text-t css-triangle-generator:triangle palette-generator:swatches
font-pairing:'Ag font-preview:text-subscript svg-viewer:bezier-curve text-shadow:'T border-radius:corners-out neo-brutalism:selection-foreground spacing-scale:pencil-ruler golden-ratio:'φ viewport-units:'vw mesh-gradient:planet
background-generator:panorama noise-texture:sparkle print-dpi:printer
# security
strip-metadata:eye-slash password-generator:password hash-generator:hash encrypt-text:lock-key password-strength:shield-check encrypt-file:file-lock decrypt-file:lock-open hmac-generator:stamp totp-generator:'2FA
passphrase-generator:quotes pin-generator:'1234 api-key-generator:key rsa-key-generator:'RSA jwt-generator:ticket hash-identifier:fingerprint caesar-cipher:'A→D vigenere-cipher:table atbash-cipher:'A↔Z
steganography:detective phishing-link-checker:fish email-header-analyzer:envelope data-redactor:marker-circle ssl-certificate-decoder:seal-check uuid-decoder:barcode password-list-generator:list-numbers token-inspector:coin-vertical
random-bytes:binary
# text
word-counter:article case-converter:text-t clean-lines:broom text-diff:git-diff find-replace:swap lorem-ipsum:paragraph slugify:link reverse-text:arrow-u-up-left remove-accents:'é remove-punctuation:'.,! remove-numbers:'1̶2̶ remove-emojis:smiley-meh
remove-extra-spaces:arrows-in-line-horizontal remove-line-breaks:key-return remove-html-tags:brackets-angle remove-zero-width:ghost smart-quotes:quotes add-line-numbers:list-numbers add-prefix-suffix:cursor-text sort-by-length:sort-descending
shuffle-lines:shuffle random-picker:hand-pointing text-repeater:repeat join-lines:arrows-merge split-to-lines:list-dashes wrap-text:arrow-u-down-left tabs-spaces:text-indent extract-emails:envelope-simple extract-urls:arrow-square-out extract-numbers:'123
extract-phone-numbers:phone word-frequency:chart-bar-horizontal character-frequency:chart-bar readability-score:book-open-text duplicate-words:copy rot13:'R13 morse-code:'·–· text-to-binary:TXT>01 text-to-hex:TXT>HEX
nato-phonetic:cell-tower pig-latin:piggy-bank palindrome-checker:arrows-left-right anagram-checker:puzzle-piece bullet-list-maker:list-bullets
markdown-editor:pencil-line latex-editor:sigma markdown-formatter:text-h markdown-toc:bookmark-simple markdown-links:link-simple repeated-phrases:repeat-once whitespace-visualizer:eye fancy-to-plain:eraser
# data
csv-to-json:CSV>JSON json-to-csv:JSON>CSV csv-to-sql:CSV>SQL csv-viewer:table csv-to-markdown:CSV>MD csv-to-html-table:CSV>HTML csv-sort:sort-ascending csv-filter:funnel csv-dedupe:stack-minus csv-columns:columns csv-transpose:swap
csv-delimiter:split-vertical csv-group-by:stack csv-column-stats:chart-bar csv-remove-empty:broom csv-sample:dice-three json-to-table:grid-four json-flatten:arrows-in-line-vertical jsonl-json:JSONL>JSON sql-insert-to-csv:SQL>CSV
mock-data-csv:mask-happy statistics-calculator:sigma correlation-calculator:chart-scatter excel-to-csv:XLS>CSV excel-to-json:XLS>JSON csv-to-excel:CSV>XLS json-to-excel:JSON>XLS merge-csv:stack-plus split-csv:square-split-vertical
vcf-to-csv:VCF>CSV csv-to-vcf:CSV>VCF text-to-sql:database
csv-studio:grid-nine spreadsheet-studio:table json-studio:file-code csv-analyzer:microscope csv-charts:presentation-chart csv-validator:list-checks csv-split-column:square-split-horizontal csv-merge-columns:arrows-merge json-viewer:tree-view json-schema-generator:shapes
json-to-sql:JSON>SQL percentile-calculator:'P95
# files
compress-any:arrows-in zip-files:file-zip unzip:folder-open file-checksum:seal-check bulk-rename:pencil-line file-to-base64:FILE>64 base64-to-file:64>FILE hex-viewer:'0xF file-type-detector:seal-question file-splitter:arrows-split file-joiner:unite
zip-inspector:folder-dashed gzip-compress:'.gz tar-extract:box-arrow-up tar-create:box-arrow-down text-encoding-converter:'UTF compare-files:git-diff duplicate-file-finder:files file-list-to-csv:tree-structure code-line-counter:file-code
merge-text-files:file-plus split-text-file:file-minus change-file-extension:file-dashed file-size-converter:hard-drive download-time-calculator:download file-inspector:file-magnifying-glass folder-overview:folders
# utilities
qr-generator:qr-code uuid-generator:fingerprint unit-converter:ruler age-calculator:cake number-to-words:123>ABC roman-numerals:'XIV cm-to-inches:CM>IN inches-to-cm:IN>CM kg-to-lbs:KG>LB lbs-to-kg:LB>KG km-to-miles:KM>MI
miles-to-km:MI>KM feet-to-meters:FT>M meters-to-feet:M>FT celsius-to-fahrenheit:°C>°F fahrenheit-to-celsius:°F>°C acres-to-cents:ACRE>CENT cents-to-sqft:CENT>FT² sqft-to-sqm:FT²>M² sqm-to-sqft:M²>FT² hectares-to-acres:HA>ACRE
gaj-to-sqft:GAJ>FT² liters-to-gallons:L>GAL gallons-to-liters:GAL>L ml-to-cups:ML>CUP grams-to-ounces:G>OZ mb-to-gb:MB>GB gb-to-mb:GB>MB kmph-to-mph:KMH>MPH mph-to-kmph:MPH>KMH height-converter:pencil-ruler
time-zone-converter:globe-hemisphere-east date-calculator:calendar-dots working-days-calculator:briefcase week-number:'W52 countdown-calculator:hourglass random-number-generator:dice-six dice-roller:dice-five coin-flip:coin team-generator:users
fuel-cost-calculator:gas-pump speed-distance-time:gauge unit-price-calculator:basket time-duration-calculator:clock-countdown shoe-size-converter:sneaker bmi-calculator:barbell calorie-calculator:orange-slice water-intake-calculator:drop
ideal-weight-calculator:person body-fat-calculator:heartbeat credit-card-validator:credit-card aadhaar-validator:identification-card pan-validator:'PAN gstin-validator:'GST ifsc-validator:bank iban-validator:'IBAN isbn-validator:book-bookmark
email-validator:envelope-open vehicle-number-validator:car
qr-scanner:scan wifi-qr:wifi-high contact-qr:identification-badge barcode-generator:barcode ean13-barcode:'EAN upca-barcode:'UPC stopwatch:timer countdown-timer:alarm pomodoro-timer:coffee world-clock:globe resolution-calculator:monitor
prime-checker:'7 factorial-calculator:'n! logarithm-calculator:'log exponent-root-calculator:radical modulo-calculator:'mod random-names:user-plus electricity-cost:plug running-pace:person-simple-run relative-time:clock-counter-clockwise
# media
media-info:info srt-to-vtt:SRT>VTT vtt-to-srt:VTT>SRT subtitle-shift:clock-clockwise subtitle-fps-converter:'fps subtitle-to-text:SRT>TXT text-to-srt:TXT>SRT timecode-converter:'0:00 video-file-size-calculator:hard-drive
audio-file-size-calculator:headphones media-duration-total:sigma exif-viewer:aperture gif-to-mp4:GIF>MP4 gif-to-webm:GIF>WEBM compress-gif:arrows-in-cardinal gif-speed:gauge reverse-gif:rewind resize-gif:arrows-out-simple webp-to-gif:WEBP>GIF
gif-to-frames:slideshow images-to-video:IMG>MP4 images-to-gif:IMG>GIF audio-to-video:MP3>MP4 screen-recorder:screencast webcam-recorder:webcam voice-recorder:microphone webcam-photo:camera
# video
video-frames:film-strip mp4-to-webm:MP4>WEBM webm-to-mp4:WEBM>MP4 mov-to-mp4:MOV>MP4 avi-to-mp4:AVI>MP4 mkv-to-mp4:MKV>MP4 wmv-to-mp4:WMV>MP4 flv-to-mp4:FLV>MP4 3gp-to-mp4:3GP>MP4 mp4-to-mov:MP4>MOV mp4-to-mkv:MP4>MKV mp4-to-avi:MP4>AVI
video-converter:arrows-clockwise compress-video:arrows-in-cardinal trim-video:scissors mute-video:speaker-slash rotate-video:arrow-clockwise flip-video:flip-horizontal resize-video:arrows-out-simple crop-video:crop video-speed:fast-forward reverse-video:rewind loop-video:repeat
boomerang-video:infinity video-to-gif:MP4>GIF video-to-webp:MP4>WEBP video-to-mp3:MP4>MP3 extract-audio:waveform change-video-fps:'fps vertical-video:device-mobile video-grayscale:circle-half video-color-adjust:sliders-horizontal
video-denoise:sparkle video-timelapse:timer video-fade:sun-dim video-blur:drop-half-bottom video-volume:speaker-high video-thumbnail:image merge-videos:unite add-audio-to-video:music-notes-plus watermark-video:stamp split-video:square-split-horizontal
# audio
audio-to-wav:ANY>WAV audio-trimmer:scissors audio-volume:speaker-high audio-speed:fast-forward wav-to-mp3:WAV>MP3 m4a-to-mp3:M4A>MP3 ogg-to-mp3:OGG>MP3 flac-to-mp3:FLAC>MP3 aac-to-mp3:AAC>MP3 opus-to-mp3:OPUS>MP3 wma-to-mp3:WMA>MP3
webm-to-mp3:WEBM>MP3 mp3-to-wav:MP3>WAV mp3-to-ogg:MP3>OGG mp3-to-m4a:MP3>M4A wav-to-flac:WAV>FLAC flac-to-wav:FLAC>WAV m4a-to-wav:M4A>WAV mp3-to-flac:MP3>FLAC audio-converter:arrows-clockwise compress-audio:arrows-in-cardinal audio-fade:bezier-curve
remove-silence:speaker-x stereo-to-mono:'1ch bass-boost:speaker-hifi audio-equalizer:faders audio-echo:broadcast pitch-shifter:music-note voice-changer:mask-happy audio-noise-reduction:sparkle 8d-audio:'8D vocal-remover:microphone-slash
normalize-audio:equalizer reverse-audio:rewind audio-compressor:arrows-in-line-vertical add-silence:pause change-sample-rate:'kHz ringtone-maker:bell-ringing loop-audio:repeat audio-joiner:unite split-audio:square-split-horizontal
tone-generator:wave-sine white-noise-generator:cloud-rain binaural-beats:headphones metronome-track:metronome dtmf-tones:dots-nine audio-waveform-image:waveform audio-spectrogram:chart-bar bpm-detector:heartbeat
frequency-sweep:pulse audio-tempo:gauge
`;

export const GLYPHS: Record<string, string> = Object.fromEntries(
  RAW.split("\n")
    .filter((l) => l && !l.startsWith("#"))
    .flatMap((l) => l.trim().split(/\s+/))
    .map((p) => [p.slice(0, p.indexOf(":")), p.slice(p.indexOf(":") + 1)]),
);
