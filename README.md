# Moving models

Web pages that show a 3D model moving above an engraved tag. Someone scans the tag's QR code, allows the camera, and points it at the engraving. There is no app to install and nothing loads from other websites.

| Address | What it is |
|---|---|
| <https://cjkuo.github.io/moving-models/> | Gallery of all models |
| <https://cjkuo.github.io/moving-models/whale/> | The whale's camera page. This is what its QR code opens |
| <https://cjkuo.github.io/moving-models/whale/?preview=1> | The whale without a camera, with a timeline |

## What is where

```
index.html          the gallery
engine/v1/          shared by every model: camera, tracking, loading screen, preview, water, particles
engine/v1/vendor/   Three.js 0.160.1 and MindAR 1.2.5, with their licenses
whale/              one folder per model
  index.html        the page (only the title differs between models)
  config.js         sizes, timing and wording
  animation.js      how it moves
  whale.glb         the 3D model
  target.png        the engraving art, shown on the start screen and in the preview
  targets.mind      what the camera looks for, made from target.png
  thumb.jpg         the gallery picture
_template/          copy this to start a new model
```

## Look at it on your computer

Opening the files directly does not work, because browsers block it. In a terminal, in this folder, run:

```bash
python3 -m http.server 8123
```

Then open <http://localhost:8123/>.

## Change timing, size or wording

Edit the model's `config.js`. Every line says what it does. Check the result in the preview, then publish.

## Add a new model

1. **Copy the template.** Duplicate the `_template` folder and give it a short name in lowercase with no spaces, such as `turtle`. The name becomes part of the address, and it cannot change once a QR code is engraved.
2. **Add your 3D model.** Replace `model.glb`. Aim for under 3.5 MB and about 80,000 triangles or fewer.
3. **Add your engraving.** Replace `target.png` with the art. It must be light and dark the same way round as the real engraving: if the laser makes light marks on a dark material, use light lines on a dark background, and set `lightArt: true` in `config.js`. Detailed, uneven art tracks best. Repeating patterns track badly.
4. **Make the tracking file.** Open <http://localhost:8123/engine/v1/compile.html>, choose your `target.png`, and put the downloaded `targets.mind` in your folder.
5. **Edit `config.js`** for wording and sizes, and the `<title>` in `index.html`.
6. **Edit `animation.js`** for the movement. The template is a small working example. `whale/animation.js` is a full one.
7. **Check it** at <http://localhost:8123/turtle/?preview=1>.
8. **Add it to the gallery.** Put a picture named `thumb.jpg` in the folder, then copy the whole `<li>` block in the main `index.html` and change its name and links.

## After engraving a real tag

A real engraving looks different from the art, so tracking improves if you use a photo of it.

1. Take a flat, evenly lit photo from straight above. Crop and straighten it to just the engraving.
2. Make a new `targets.mind` from the photo with the page in step 4 above. Leave `target.png` as it is.
3. Publish again. The address and QR code stay the same.

This step is required if the engraving comes out the opposite way round from `target.png` (light where the art is dark). The camera sees that as a different picture.

## Engine versions

Every model uses `engine/v1`, so a change there affects all of them. Small fixes are fine: check every model's preview afterward. For a bigger change, copy `engine/v1` to `engine/v2` and point only the new models at it, in their `index.html` and `animation.js`. Tags that are already engraved then keep working.
