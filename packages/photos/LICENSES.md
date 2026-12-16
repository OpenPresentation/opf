# Licenses of @openpresentation/photos

The package has two kinds of content, under different terms.

**The code and the manifest** (`index.js`, `node.js`, their type files, `photos.manifest.json` and this note) are under the
MIT License in [LICENSE](LICENSE).

**The photographs** in `photos/` are not under the MIT License. Each one keeps its own status, recorded in its manifest record
(`license`, `licenseBasis`, `evidence`, `checked`). Only two values are allowed, and `pnpm check:picture-licenses` fails on any
other:

- `CC0-1.0`: the author dedicated the picture to the public domain with the
  [Creative Commons CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) dedication (for The Metropolitan
  Museum of Art, its Open Access program, which releases the pictures of public-domain works under CC0). CC0 waives copyright and
  related rights worldwide as far as the law allows; you may copy, change and use the picture for any purpose, also
  commercially, without asking and without credit.
- `public-domain`: the picture is a work of the United States federal government (NASA, the National Park Service, the U.S. Fish
  and Wildlife Service, the U.S. Department of Agriculture and its agencies, the U.S. Geological Survey), made by an
  employee as part of their official duties. Such works are not protected by copyright in the United States
  ([17 U.S.C. 105](https://www.law.cornell.edu/uscode/text/17/105)). `licenseBasis` names the agency. Outside the United
  States the U.S. government may in principle claim copyright in its works; the agencies named here publish these pictures
  for free public use.

Neither status needs a credit line, but the manifest keeps the author and the source page of every picture, and giving credit
is good practice. Some things a license cannot clear stay your responsibility: a picture of a place or object does not grant
trademark or other rights in what it shows, and the NASA media guidelines ask that NASA's name and insignia not be used to
imply an endorsement. The set was chosen and cropped so that no picture shows a logo, a readable brand name, a signature, a
watermark or an identifiable face; `edits` in each record lists the crops.

The license of each picture was read from its source page when it was downloaded (`checked`), and `evidence` links the page
that shows it.
