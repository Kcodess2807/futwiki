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

## The ball

`public/ball/` is the scanned [Football](https://polyhaven.com/a/football) from Poly Haven (CC0). `scripts/ball.cjs` keeps the inflated ball,
cleans the worn leather, darkens the twelve five-sided panels and shrinks the textures.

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
- `public/photos/glory/` holds pictures of the great seasons told in the museums. `data/glory.json` records what each shows, its author and licence. Resized; three were cropped.

A free licence covers the photograph only. **Players' rights to their image, and the trade marks and designs on shirts, trophies and boards,
are separate and should be checked before a public launch.**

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

## The walk-through museum

- `public/museum/parquet.webp`: "Herringbone Parquet" from Poly Haven (https://polyhaven.com/a/herringbone_parquet), CC0, made smaller.
- `public/ball/old.webp`: the football from the ball section above, recoloured to brown leather for the old ball in the first room.
