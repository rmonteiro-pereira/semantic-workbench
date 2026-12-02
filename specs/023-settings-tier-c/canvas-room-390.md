# Canvas room at 390 px: `main` 25bb2ff1 against the branch

Measured on the phone with touch, light theme, in the Graph, Neighborhood and lineage stages of the whole-journey
comparison (branch at c1b888c5). Heights and widths are CSS pixels. "Cards whole on screen" counts the cards drawn
in the canvas and how many of them are wholly inside the screen. "Centre + neighbours at first view" is judged at
each case's first view and in full screen without scrolling inside the canvas. No row reads no. After leaving
full screen, Neighborhood cards shows one of its two cards whole: the page is not scrolled back, so the canvas
runs past the bottom of the screen (see the follow-ups in `GATE.md`).

| Case | Stage | Canvas height main / 023 | Card width main / 023 | Cards at main's size | Cards whole on screen main / 023 | Centre on screen | Centre + neighbours at first view | Exit control on screen |
|---|---|---|---|---|---|---|---|---|
| Neighborhood | first-view | 517 / 517 | 72 / 72 | yes | 13/13 / 13/13 | - | yes | - |
| Neighborhood | walk-1 | 205 / 206 | 56 / 56 | yes | 6/6 / 6/6 | - | - | - |
| Neighborhood | walk-2 | 205 / 206 | 59 / 59 | yes | 5/5 / 5/5 | - | - | - |
| Neighborhood | walk-3 | 205 / 206 | 58 / 58 | yes | 6/6 / 6/6 | - | - | - |
| Neighborhood | back-after-walk | 205 / 206 | 59 / 59 | yes | 5/5 / 5/5 | - | - | - |
| Neighborhood | expanded | 185 / 185 | 34 / 34 | yes | 14/14 / 14/14 | - | - | - |
| Neighborhood | full-pierce | 456 / 440 | 34 / 34 | yes | 30/30 / 30/30 | - | - | - |
| Neighborhood | expansion-collapsed | 517 / 517 | 72 / 72 | yes | 13/13 / 13/13 | - | - | - |
| Neighborhood | after-fit | 517 / 517 | 72 / 72 | yes | 13/13 / 13/13 | - | - | - |
| Neighborhood | zoomed-in | 517 / 517 | 250 / 250 | yes | 1/1 / 1/1 | - | - | - |
| Neighborhood | node-selected | 205 / 206 | 56 / 56 | yes | 6/6 / 6/6 | - | - | - |
| Neighborhood | labels-on | 205 / 206 | 56 / 56 | yes | 6/6 / 6/6 | - | - | - |
| Neighborhood | legend-open | 205 / 206 | 56 / 56 | yes | 6/6 / 6/6 | - | - | - |
| Neighborhood | options-open | 205 / 206 | 56 / 56 | yes | 6/6 / 6/6 | - | - | - |
| Neighborhood | fullscreen | 346 / 280 | 75 / 75 | yes | 6/6 / 6/6 | - | yes | - |
| Neighborhood | fullscreen-node-selected | 346 / 280 | 75 / 75 | yes | 6/6 / 6/6 | - | - | - |
| Neighborhood | stages | 205 / 206 | 56 / 56 | yes | 6/6 / 6/6 | - | - | - |
| Neighborhood cards | first-view | 517 / 517 | 83 / 83 | yes | 13/13 / 13/13 | - | yes | - |
| Neighborhood cards | controls-open | 517 / 517 | 83 / 83 | yes | 13/13 / 13/13 | - | - | - |
| Neighborhood cards | card-actions | 517 / 517 | 175 / 175 | yes | 3/3 / 2/3 | - | - | - |
| Neighborhood cards | after-expand | 517 / 517 | 250 / 250 | yes | 2/2 / 1/2 | - | - | - |
| Neighborhood cards | after-recenter | 205 / 206 | 75 / 75 | yes | 6/6 / 6/6 | - | - | - |
| Neighborhood cards | after-back | 517 / 517 | 250 / 250 | yes | 2/2 / 1/2 | - | - | - |
| Neighborhood cards | full-screen | 664 / 574 | 250 / 250 | yes | 2/3 / 2/3 | - | yes | - |
| Neighborhood cards | exit-full-screen | 517 / 517 | 250 / 250 | yes | 2/2 / 1/2 | - | - | - |
| Graph network | first-view | 597 / 597 | 145 / 145 | yes | 49/49 / 49/49 | - | yes | - |
| Graph network | after-fit | 597 / 597 | 145 / 145 | yes | 49/49 / 49/49 | - | - | - |
| Graph network | zoomed-in | 597 / 597 | 404 / 404 | yes | 0/16 / 0/16 | - | - | - |
| Graph network | node-selected | 285 / 286 | 71 / 71 | yes | 49/49 / 49/49 | - | - | - |
| Graph network | labels-on | 597 / 597 | 145 / 145 | yes | 49/49 / 49/49 | - | - | - |
| Graph network | mini-map-on | 597 / 597 | 145 / 145 | yes | 49/49 / 49/49 | - | - | - |
| Graph network | legend-open-failed | 597 / 597 | 145 / 145 | yes | 49/49 / 49/49 | - | - | - |
| Graph network | options-open | 597 / 597 | 145 / 145 | yes | 49/49 / 49/49 | - | - | - |
| Graph network | fullscreen | 778 / 780 | 151 / 151 | yes | 49/49 / 49/49 | - | yes | - |
| Graph network | fullscreen-node-selected | 459 / 461 | 115 / 115 | yes | 49/49 / 49/49 | - | - | - |
| Graph network | grouping-menu | 597 / 597 | 145 / 145 | yes | 49/49 / 49/49 | - | - | - |
| Graph network | group-suggested-communities | 597 / 597 | 145 / 145 | yes | 49/49 / 49/49 | - | - | - |
| Graph network | group-automatic | 597 / 597 | 145 / 145 | yes | 49/49 / 49/49 | - | - | - |
| Graph network | areas-collapsed | 581 / 581 | 135 / 135 | yes | 8/8 / 8/8 | - | - | - |
| Graph network | area-expanded | 581 / 581 | 303 / 303 | yes | 16/16 / 16/16 | - | - | - |
| Graph network | all-areas-expanded | 597 / 597 | 145 / 145 | yes | 49/49 / 49/49 | - | - | - |
| Model network | first-view | 597 / 597 | 168 / 168 | yes | 49/49 / 49/49 | - | yes | - |
| Model network | controls-open | 597 / 597 | 168 / 168 | yes | 49/49 / 49/49 | - | - | - |
| Model network | before-open-area | 581 / 581 | 156 / 156 | yes | 8/8 / 8/8 | - | - | - |
| Model network | after-open-area | 581 / 581 | 350 / 350 | yes | 16/16 / 16/16 | - | - | - |
| Model network | after-show-all | 597 / 597 | 168 / 168 | yes | 49/49 / 49/49 | - | - | - |
| Model network | full-screen | 778 / 780 | 173 / 173 | yes | 49/49 / 49/49 | - | yes | - |
| Model network | exit-full-screen | 597 / 597 | 168 / 168 | yes | 49/49 / 49/49 | - | - | - |
| Contract lineage | first-view | 512 / 512 | 145 / 145 | yes | 12/12 / 12/12 | yes | yes | - |
| Contract lineage | column-selected | 512 / 512 | 360 / 360 | yes | 2/2 / 2/2 | yes | - | - |
| Contract lineage | hops-1-list | 512 / 512 | 95 / 95 | yes | 19/19 / 19/19 | yes | - | - |
| Contract lineage | hops-2-list | 512 / 512 | 56 / 56 | yes | 1/1 / 1/1 | yes | - | - |
| Contract lineage | hops-3-list | 512 / 512 | 42 / 42 | yes | 1/1 / 1/1 | yes | - | - |
| Contract lineage | more-columns | 512 / 512 | 360 / 360 | yes | 1/1 / 1/1 | yes | - | - |
| Contract lineage | column-filter | 550 / 550 | 360 / 360 | yes | 1/1 / 1/1 | yes | - | - |
| Contract lineage | walk-1-before | 512 / 512 | 44 / 44 | yes | 1/1 / 1/1 | yes | - | - |
| Contract lineage | walk-1-after | 512 / 512 | 47 / 47 | yes | 1/1 / 1/1 | yes | - | - |
| Contract lineage | walk-2-before | 512 / 512 | 47 / 47 | yes | 1/1 / 1/1 | yes | - | - |
| Contract lineage | walk-2-after | 512 / 512 | 47 / 47 | yes | 1/1 / 1/1 | yes | - | - |
| Contract lineage | walk-3-before | 512 / 512 | 47 / 47 | yes | 1/1 / 1/1 | yes | - | - |
| Contract lineage | walk-3-after | 512 / 512 | 71 / 71 | yes | 42/42 / 42/42 | yes | - | - |
| Contract lineage | after-fit | 512 / 512 | 71 / 71 | yes | 42/42 / 42/42 | yes | - | - |
| Contract lineage | zoomed-in | 512 / 512 | 360 / 360 | yes | 0/1 / 0/1 | - | - | - |
| Contract lineage | node-selected | 512 / 512 | 71 / 71 | yes | 51/51 / 51/51 | yes | - | - |
| Contract lineage | labels-on | 512 / 512 | 71 / 71 | yes | 42/42 / 42/42 | yes | - | - |
| Contract lineage | legend-open | 473 / 512 | 71 / 71 | yes | 42/42 / 42/42 | yes | - | - |
| Contract lineage | options-open | 473 / 512 | 71 / 71 | yes | 42/42 / 42/42 | yes | - | - |
| Contract lineage | fullscreen | 618 / 618 | 80 / 80 | yes | 42/42 / 42/42 | yes | yes | yes |
| Contract lineage | fullscreen-node-selected | 618 / 618 | 73 / 73 | yes | 51/51 / 51/51 | yes | - | yes |
| Contract lineage | overview-first-view | 550 / 550 | 118 / 118 | yes | 19/19 / 19/19 | yes | yes | - |
| Contract lineage | overview-after-zoom-out | 550 / 550 | 64 / 64 | yes | 19/19 / 19/19 | yes | - | - |
| Contract lineage | full-screen | 695 / 695 | 64 / 64 | yes | 19/19 / 19/19 | yes | yes | yes |
| Contract lineage | exit-full-screen | 550 / 550 | 64 / 64 | yes | 19/19 / 19/19 | yes | - | - |
| Contract lineage | after-recenter | 512 / 512 | 225 / 225 | yes | 5/5 / 5/5 | yes | - | - |
| Contract lineage | after-back | 518 / 518 | 92 / 92 | yes | 35/35 / 35/35 | yes | - | - |
| Table lineage | first-view | 350 / 350 | 108 / 108 | yes | 12/12 / 12/12 | yes | yes | - |
| Table lineage | column-selected | 350 / 350 | 360 / 360 | yes | 2/2 / 2/2 | yes | - | - |
| Table lineage | hops-1-list | 350 / 350 | 89 / 89 | yes | 19/19 / 18/19 | yes | - | - |
| Table lineage | hops-2-list | 350 / 350 | 44 / 44 | yes | 1/1 / 1/1 | yes | - | - |
| Table lineage | hops-3-list | 350 / 350 | 33 / 33 | yes | 1/1 / 1/1 | yes | - | - |
| Table lineage | more-columns | 350 / 350 | 360 / 360 | yes | 1/1 / 1/1 | yes | - | - |
| Table lineage | column-filter | 388 / 388 | 360 / 360 | yes | 1/1 / 1/1 | yes | - | - |
| Table lineage | walk-1-before | 350 / 350 | 108 / 108 | yes | 12/12 / 12/12 | yes | - | - |
| Table lineage | walk-1-after | 350 / 350 | 37 / 37 | yes | 1/1 / 1/1 | yes | - | - |
| Table lineage | walk-2-before | 350 / 350 | 37 / 37 | yes | 1/1 / 1/1 | yes | - | - |
| Table lineage | walk-2-after | 350 / 350 | 37 / 37 | yes | 1/1 / 1/1 | yes | - | - |
| Table lineage | walk-3-before | 350 / 350 | 37 / 37 | yes | 1/1 / 1/1 | yes | - | - |
| Table lineage | walk-3-after | 350 / 350 | 58 / 58 | yes | 42/42 / 42/42 | yes | - | - |
| Table lineage | after-fit | 350 / 350 | 58 / 58 | yes | 42/42 / 36/42 | yes | - | - |
| Table lineage | zoomed-in | 350 / 350 | 360 / 360 | yes | 0/6 / 0/6 | - | - | - |
| Table lineage | node-selected | 350 / 350 | 52 / 52 | yes | 51/51 / 51/51 | yes | - | - |
| Table lineage | labels-on | 350 / 350 | 58 / 58 | yes | 42/42 / 42/42 | yes | - | - |
| Table lineage | legend-open | 330 / 350 | 55 / 58 | yes | 42/42 / 42/42 | yes | - | - |
| Table lineage | options-open | 330 / 350 | 55 / 58 | yes | 42/42 / 36/42 | yes | - | - |
| Table lineage | fullscreen | 637 / 637 | 83 / 83 | yes | 42/42 / 42/42 | yes | yes | yes |
| Table lineage | fullscreen-node-selected | 637 / 637 | 73 / 73 | yes | 51/51 / 51/51 | yes | - | yes |
| Table lineage | overview-first-view | 388 / 388 | 104 / 104 | yes | 19/19 / 19/19 | yes | yes | - |
| Table lineage | overview-after-zoom-out | 388 / 388 | 64 / 64 | yes | 19/19 / 19/19 | yes | - | - |
| Table lineage | full-screen | 695 / 695 | 64 / 64 | yes | 19/19 / 19/19 | yes | yes | yes |
| Table lineage | exit-full-screen | 388 / 388 | 64 / 64 | yes | 19/19 / 19/19 | yes | - | - |
| Table lineage | after-recenter | 350 / 350 | 159 / 159 | yes | 5/5 / 5/5 | yes | - | - |
| Table lineage | after-back | 356 / 356 | 78 / 78 | yes | 35/35 / 35/35 | yes | - | - |
| Mapping lineage | overview-first-view | 571 / 571 | 82 / 82 | yes | 9/9 / 9/9 | yes | yes | - |
| Mapping lineage | overview-after-zoom-out | 571 / 571 | 64 / 64 | yes | 9/9 / 9/9 | yes | - | - |
| Mapping lineage | full-screen | 716 / 656 | 64 / 64 | yes | 9/9 / 9/9 | yes | yes | yes |
| Mapping lineage | exit-full-screen | 571 / 571 | 64 / 64 | yes | 9/9 / 9/9 | yes | - | - |
| Mapping lineage | after-recenter | 540 / 540 | 83 / 83 | yes | 5/5 / 5/5 | yes | - | - |
| Mapping lineage | after-back | 539 / 539 | 82 / 82 | yes | 9/9 / 9/9 | yes | - | - |
