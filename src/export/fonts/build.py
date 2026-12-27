"""Builds noto-sans-subset.ttf, the font PDF exports embed for characters outside WinAnsi.

Sources are OFL-1.1 (see OFL.txt). Tools: fonttools 4.69.1 and brotli in a throwaway venv; neither the
tools nor the font packages are project dependencies. From an empty directory:

  for p in noto-sans@6.0.1 noto-sans-math@6.0.0 noto-sans-symbols-2@6.0.0; do
    name=${p%@*}; mkdir -p pkg/$name
    npm pack @fontsource/$p && tar xzf fontsource-$name-${p#*@}.tgz -C pkg/$name
  done
  python build.py pkg noto-sans-subset.ttf
"""
import sys, tempfile, os
from fontTools import subset, merge
from fontTools.ttLib import TTFont

src, out = sys.argv[1], sys.argv[2]
RANGES = (
    '20-7E,A0-24F,2BB-2BC,2C6-2DD,300-36F,370-3FF,400-4FF,1E00-1EFF,'
    '2010-2027,2030-205E,20A0-20C0,2100-214F,2150-215F,2190-2199,21D0-21D4,'
    '2202,2206,220F,2211-2212,221A,221E,222B,2248,2260-2261,2264-2265,'
    '25A0-25A1,25AA-25AB,25B2-25B3,25B6,25BA,25BC-25BD,25C0,25C6-25C7,25CB,25CF,2605-2606,'
    '2713-2718,2764,2794,279C,FFFD'
)
wanted = set()
for part in RANGES.split(','):
    low, _, high = part.partition('-')
    wanted.update(range(int(low, 16), int(high or low, 16) + 1))

# Order matters: the text font wins, the math and symbol fonts only fill its gaps.
FILES = [f'noto-sans-{s}-400-normal' for s in
         ('latin', 'latin-ext', 'greek', 'cyrillic', 'cyrillic-ext', 'vietnamese', 'extra')]
FILES += ['noto-sans-math-math-400-normal', 'noto-sans-symbols-2-symbols-400-normal']
PACKAGES = ['noto-sans-symbols-2', 'noto-sans-math', 'noto-sans']

def find(name):
    package = next(p for p in PACKAGES if name.startswith(p + '-'))
    return os.path.join(src, package, 'package', 'files', name + '.woff2')

with tempfile.TemporaryDirectory() as tmp:
    parts = []
    for name in FILES:
        font = TTFont(find(name))
        take = wanted & set(font.getBestCmap())
        if not take:
            continue
        wanted -= take
        options = subset.Options()
        options.hinting = False
        options.layout_features = []
        options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
        options.drop_tables += ['GSUB', 'GPOS', 'GDEF', 'MATH', 'STAT', 'vhea', 'vmtx', 'gasp', 'meta', 'DSIG']
        options.notdef_outline = True
        subsetter = subset.Subsetter(options)
        subsetter.populate(unicodes=take)
        subsetter.subset(font)
        font.flavor = None
        parts.append(os.path.join(tmp, name + '.ttf'))
        font.save(parts[-1])
    merged = merge.Merger().merge(parts)
    merged.save(out)

font = TTFont(out)
print(os.path.getsize(out), 'bytes,', len(font.getBestCmap()), 'characters; not available:',
      ' '.join(f'{c:04X}' for c in sorted(wanted)))
