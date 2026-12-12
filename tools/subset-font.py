"""Refresh the prebuilt Chinese UI font after copy changes.
Requires fonttools[woff]. The input Noto Sans SC file is supplied by the user.
"""
from pathlib import Path
import argparse

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("font", type=Path, help="NotoSansSC[wght].ttf or the static Black font")
args = parser.parse_args()
source = TTFont(args.font)
if "fvar" in source:
    source = instantiateVariableFont(source, {"wght": 900}, inplace=True)
if source["OS/2"].usWeightClass != 900:
    raise ValueError("Expected Black (weight 900)")
files = [root / "index.html", *(root / "src").rglob("*.ts")]
chars = {c for path in files for c in path.read_text(encoding="utf-8") if ord(c) > 127}
missing = [c for c in sorted(chars) if 0x4E00 <= ord(c) <= 0x9FFF and ord(c) not in source.getBestCmap()]
if missing:
    raise ValueError("Missing Han glyphs: " + "".join(missing))
options = subset.Options()
options.hinting = False
options.flavor = "woff2"
processor = subset.Subsetter(options=options)
processor.populate(text="".join(sorted(chars)))
processor.subset(source)
source.flavor = "woff2"
destination = root / "public/fonts/wave.woff2"
source.save(destination)
print("Included", len(source.getBestCmap()), "codepoints in", destination)

