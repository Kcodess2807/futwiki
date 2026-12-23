# Outside pictures and files

Everything here was made by someone else. Each entry says where it came from, under what terms, and what was changed.
Checked 23 December 2026.

## The Earth

| Files in `public/earth/` | Source | Terms |
|---|---|---|
| `day*.webp`, `*-day.webp` | [Land shallow topo 2048](https://commons.wikimedia.org/wiki/File:Land_shallow_topo_2048.jpg), NASA Goddard, Reto Stöckli | Public domain |
| `night*.webp`, `*-night.webp` | [Black Marble 2016](https://commons.wikimedia.org/wiki/File:BlackMarble20161km.jpg), NASA Earth Observatory | Public domain |

Resized and cut by `scripts/earth-photo.cjs`; the night picture keeps only its brightness. Using them does not mean NASA endorses the site.
`data/places.json` holds where each country and ground lies, from Wikidata (CC0), pulled by `scripts/pull-places.ts`. A ground only counts
when it lies within 60 km of the club's city; otherwise the club stands in its city (`city: true`).

## Club grounds

`public/photos/grounds/` holds one photograph per ground from Wikimedia Commons. `data/grounds.json` records the author, licence and page of each;
the site shows them on the club's page. Resized and cropped; the site darkens and tints them while drawing. Photographs under a CC BY-SA licence stay under it.
Crests, sponsor names and people in the crowd may be visible in them, as photographed.

## Photographs of players, trophies and stories

`public/photos/` holds photographs from Wikimedia Commons. `data/photos.json` records, for each one, what it shows, the author, the
licence, the Commons page and what was changed; the site shows the same under "Photos and sources".

- Players were cut out of their backgrounds. No face, body, shirt or action was altered, and each stands in front of the planet or a plain colour, never in another photographed place.
- The cut-out photographs under CC BY-SA are shared on the same licence.
- `road-*.webp` are pieces cut out of `champs`, `parade` and `ucls`, on the same licences.
- `*-depth.webp` says how near each point of a photo is. It was estimated on this computer with Depth Anything V2 Small (Apache 2.0).
  The site ships only the resulting pictures, not the model.
- New Zealand is shown by Chris Wood in his club shirt, because no large free photo in New Zealand's was found.

A free licence covers the photograph only. **Players' rights to their image, and the trade marks and designs on shirts, trophies and boards,
are separate and should be checked before a public launch.**

## Stadium

| File | What | Source | Terms |
|---|---|---|---|
| `public/stadium/pitch-8k.webp`, `pitch-4k.webp`, `pitch-2k.webp` | 360° photograph of Orlando Stadium, Soweto, taken from the centre spot | [Poly Haven: Orlando Stadium](https://polyhaven.com/a/orlando_stadium) | CC0 |
| `public/stadium/light-1k.hdr` | The same capture with its full range of light; it lights the 3D objects | same | CC0 |
| `public/stadium/grass.webp` | A patch of the pitch cut from the photograph, used to keep the grass sharp | same | CC0 |

Changed by `scripts/stadium-photo.cjs`: a club's crests and name on the main stand, a company name and the lettering on the
advertising ribbon were painted over, because this atlas shows no club marks and no advertising. Nothing else was retouched.

## Museum hall

| File | What | Source | Terms |
|---|---|---|---|
| `public/museum/hall-8k.webp`, `hall-4k.webp` | 360° photograph of a music hall | [Poly Haven: Music Hall 02](https://polyhaven.com/a/music_hall_02) | CC0 |
| `public/museum/light-1k.hdr` | The same capture with its full range of light | same | CC0 |

Changed by `scripts/hall-photo.cjs`: framed photographs of real people on the two end walls were painted over. The hall belongs to no
football club; every museum in the atlas uses the same one.

## Flags

`public/flags.webp` (and the smaller `flags-small.webp`) holds one flag per FIFA member. `scripts/pull-marks.cjs` finds each member's country on Wikidata (CC0)
and takes that country's flag file from Wikimedia Commons. The Commons page of every flag is in `data/flags.json`.
National flags are in the public domain; a few countries restrict how theirs may be used.

Members left without a flag, because their flag in football is not simply their country's and could not be confirmed, are
listed in `docs/data-gaps.md` with the reason in `data/flags.json` (`unsure`).

## Logos

`public/marks/` holds the logo Wikidata gives (property P154) for a governing body or international competition, where
Wikimedia Commons hosts that file. `data/marks.json` records each file's Commons page and the licence Commons states.
Most are plain lettering that copyright does not protect. **All of them are trade marks of their owners.** They are shown
small, beside the name, only to identify the organisation. The site says it is independent on its opening page.
Before a public launch, the owners' brand rules should be checked, or permission asked.

Bodies and competitions without a file on Commons show no logo. Club crests and league logos are not used.

## Typeface

Archivo, SIL Open Font License, from the `@fontsource-variable/archivo` package.
