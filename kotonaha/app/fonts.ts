/*
 * Self-hosted webfonts (subsetted by unicode-range, loaded on demand) — docs/ui/foundations.md
 * - MiSans (UI)                  : misans, Xiaomi MiSans license (free commercial use)
 * - LXGW WenKai (essays)         : lxgw-wenkai-webfont, OFL-1.1
 * - Noto Sans CJK SC (Shorts, CJK < 14px) : official hinted OTF sliced by scripts/build-noto-cjk-webfont.py
 *   into public/fonts/noto-sans-cjk-sc (OFL-1.1); faces in app/noto-sans-cjk-sc.css
 * - JetBrains Mono (code / meta) : official hinted webfonts in public/fonts (OFL-1.1), declared in globals.css
 *   (the Fontsource build strips TrueType hinting, which blurs small sizes on Windows)
 */
import "misans/lib/Normal/MiSans-Regular.min.css";
import "misans/lib/Normal/MiSans-Medium.min.css";
import "misans/lib/Normal/MiSans-Semibold.min.css";

import "lxgw-wenkai-webfont/lxgwwenkai-regular.css";
import "lxgw-wenkai-webfont/lxgwwenkai-bold.css";

import "./noto-sans-cjk-sc.css";
