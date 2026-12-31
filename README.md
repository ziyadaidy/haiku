# Haiku هايكو

A property trading game set in modern Egypt, from Beni Suef to Sahel.

**Play it: https://ziyadaidy.github.io/haiku/**

Play on one screen, or open a table and send the link: everyone plays from their own phone, with no accounts.

It is a plain website with no server of its own. Phones find each other through free public message relays (the list is at the top of `relay.js`). Everything goes through all of them at once, encrypted with a key made from the table's code, so a relay can't read it. Anyone who has a table's link can join that table.

| File | What it does |
| --- | --- |
| `engine.js` | The rules, places, prices, cards and computer players |
| `scene.js`, `models.js` | The 3D board and pieces |
| `fireworks.js` | New Year fireworks over the map, from 31 December to 2 January |
| `app.js` | The screens |
| `relay.js` | Playing from separate phones |

Uses [three.js](https://threejs.org) and [QR Code Generator](https://github.com/kazuhikoarase/qrcode-generator), both under the MIT licence.
