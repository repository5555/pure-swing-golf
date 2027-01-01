# Golfer models

- `golfer.glb`, `golfer_putt.glb`: character and golf swings from Mixamo (Adobe), used under Mixamo's royalty-free terms.
- `golfer_real.glb`, `golfer_real_putt.glb` (Version 3): an original character made with Epic Games'
  MetaHuman Creator, used under the Unreal Engine EULA, and prepared for the web by `tools/metahuman_golfer.py`. His slacks, polo collar, belt, cap, shoes and glove are original, made by `tools/golf_outfit.py`; their folds (`golfer_real_fit.bin`, `golfer_real_folds.jpg`) come from our own cloth simulation, `tools/golf_drape.py`.
  The motion is the same Mixamo capture, moved onto this body. MetaHuman content may not be used to train or test AI.
- `golfer_brian.glb`, `golfer_brian_putt.glb` (Version 4): a character from Mixamo (Adobe), used under Mixamo's royalty-free terms, dressed and prepared by `tools/brian_golfer.py`.
- `golfer_real_head.glb`, `golfer_brian_head.glb`: hats, hair and beards, our own, fitted to each head by `tools/headwear.py`.
- `moves.bin` (what he does before and after a shot: teeing up, reading putts, finishes, celebrating, walking off): motion only, from Mixamo (Adobe) under the same terms, prepared by `tools/mixamo_moves.py`.
- `field.jpg` (faces on the tournament leaderboard): pictures of Version 4 taken in this game, in different clothes, hats and hair. The players and their names are made up.
- `folk.bin.gz`, `folk.webp`, `folkmask.webp` (the gallery): people from the Microsoft Rocketbox Avatar Library, MIT License, Copyright (c) 2020 Microsoft, made smaller, re-dressed and re-colored for this game.
- `store.webp`, `faces.jpg`, and the course photos and maps in `assets/courses/`: pictures taken in this game. The courses, players and brands are made up.
