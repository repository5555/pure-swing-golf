# Golfer models

- `golfer.glb`, `golfer_putt.glb`: character and golf swings from Mixamo (Adobe), used under Mixamo's royalty-free terms.
- `golfer_real.glb`, `golfer_real_putt.glb` (realistic golfer, work in progress): an original character made with Epic Games'
  MetaHuman Creator, used under the Unreal Engine EULA, and prepared for the web by `tools/metahuman_golfer.py`. His slacks, polo collar, belt, cap, shoes and glove are original, made by `tools/golf_outfit.py`; their folds (`golfer_real_fit.bin`, `golfer_real_folds.jpg`) come from our own cloth simulation, `tools/golf_drape.py`.
  The motion is the same Mixamo capture, moved onto this body. MetaHuman content may not be used to train or test AI.
- `moves.bin` (what he does before and after a shot: teeing up, reading putts, finishes, celebrating, walking off): motion only, from Mixamo (Adobe) under the same terms, prepared by `tools/mixamo_moves.py`.
