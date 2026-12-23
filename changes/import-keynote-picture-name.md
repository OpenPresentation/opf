---
type: fixed
packages: [pptx]
---
A picture that Keynote saved no longer imports its object name, such as "OPF image 1", as alt text (#1479). The image has no `alt`, so validation reports it as missing, and the import reports `generated-alt-dropped`.
