---
type: fixed
packages: [pptx]
native: none
native-reason: The drawn slides are unchanged; the image and embed tags no longer record a relative path, and the document records store a resolved relative picture as its media part instead of the path.
---
I4 (decks study): a picture imported from an OPF export resolves from the imported deck. A picture authored from a relative path used to come back as that path (the image tag's source, an embed's preview, and the document records' assets, backgrounds and logos), which resolves only beside the source deck; it now imports as its bytes (a `data:` URI), as a picture PowerPoint created always did. An http(s) URL still comes back as written while the picture is unchanged.
