---
type: added
packages: [opf, render, pptx]
---
DD-03: Inter, DM Sans and Lato in the open font pack and the font policy, each previewing as itself. Inter (`@expo-google-fonts/inter` 0.4.2; rsms/inter v4.1 reserves no font name) and DM Sans (`@expo-google-fonts/dm-sans` 0.4.2) ship 400, 500, 600 and 700 with the 400 and 700 italics; Lato, whose OFL reserves the name "Lato", ships the unmodified google/fonts files at 300, 400, 700 and 900 with the 400 and 700 italics (the release has no 500 or 600). A font scheme that names one of them now draws with its own faces in the preview, and the PPTX names their weight faces by style-link name (`Inter SemiBold`), which the importer maps back to the family. The office registry lists 127 lazy faces.
