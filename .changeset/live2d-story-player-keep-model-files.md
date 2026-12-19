---
"@platform/live2d-story-player": patch
"@apps/media-lab-site": patch
"@apps/classic-site": patch
"@apps/sekai-viewer-neo": patch
---

The stage no longer downloads the models a second time after loading reaches 100%: the preload now keeps the moc, physics, texture and motion files it downloads, and building the models reads them from memory. On a phone this could add half a minute before the story started.
