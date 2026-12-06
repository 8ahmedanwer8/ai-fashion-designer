"""Curated apparel design constraints, construction recipes, and production rules for pgvector RAG."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class ConstraintDoc:
    slug: str
    category: str
    title: str
    content: str


SEED_CONSTRAINTS: list[ConstraintDoc] = [
    ConstraintDoc(
        slug="contrast-ink-legibility",
        category="print-production",
        title="Ink-to-Fabric Contrast Ratio",
        content=(
            "Screen-printed and embroidered text must maintain high contrast against the underlying fabric panel "
            "(target WCAG >= 4.5:1, minimum 2.5:1). Use light inks (white, cream, pastel, metallic) on dark "
            "fabrics (black, navy, forest, charcoal) and dark inks on light fabrics (white, cream, tan, heather). "
            "Never place body text over busy graphic focal points without clear separation."
        ),
    ),
    ConstraintDoc(
        slug="hierarchy-and-scale",
        category="layout",
        title="Apparel Print Hierarchy & Scale",
        content=(
            "Keep one primary focal element per garment side. Left-chest logos should stay compact (65-85px) inside "
            "the left-chest print area; back graphics should be bold and large (200-240px) centered on x=300. "
            "Supporting slogans should be 35-60% of the headline size with 10-20px vertical breathing room."
        ),
    ),
    ConstraintDoc(
        slug="full-zip-clearance",
        category="construction-constraint",
        title="Full-Zip Front Closure Print Clearance",
        content=(
            "When a garment has closure='full-zip', never place centered front artwork or text crossing x=300 "
            "because the zipper teeth split the graphic and prevent clean screen printing. Prefer left-chest "
            "embroidered crests or large back-center prints on full-zip hoodies and jackets."
        ),
    ),
    ConstraintDoc(
        slug="pocket-seam-clearance",
        category="construction-constraint",
        title="Pocket & Waistband Clearance",
        content=(
            "Keep front chest prints above kangaroo or split-kangaroo pockets and away from ribbed waistbands. "
            "On garments with chest-flap or chest-dual pockets, avoid overlapping pocket seams with large prints; "
            "use back-center prints or compact above-pocket typography instead."
        ),
    ),
    ConstraintDoc(
        slug="embroidery-production-limits",
        category="embroidery",
        title="Embroidery Thread & Detail Limits",
        content=(
            "Commercial embroidery is practical up to ~6-12 flat thread colors with no gradients or photo shading. "
            "Minimum text size for clean satin-stitch lettering is ~18px using sturdy fonts (Graduate, Archivo Black, "
            "Bebas Neue, Inter bold). Minimum embroidered graphic dimension is ~45px. Left-chest crests and varsity "
            "patches are classically embroidered."
        ),
    ),
    ConstraintDoc(
        slug="recipe-varsity-jacket",
        category="construction-recipe",
        title="Varsity / Letterman Jacket Construction",
        content=(
            "Build varsity jackets with garment='jacket', fit='boxy', sleeveCut='raglan', closure='snaps', "
            "pocket='welt', hem='ribbed', cuffs='ribbed', and trim={style:'varsity-double', color:contrast}. "
            "Classic colorway: deep body (forest green, navy, burgundy) with cream/bone raglan sleeves and matching "
            "welt pockets, plus embroidered left-chest chenille/satin crest."
        ),
    ),
    ConstraintDoc(
        slug="recipe-workwear-chore",
        category="construction-recipe",
        title="Workwear Chore Shirt / Canvas Jacket Construction",
        content=(
            "Build workwear chore jackets and overshirts with garment='workshirt', fit='boxy', sleeves='long', "
            "sleeveCut='dropped', collar='camp', closure='buttons', pocket='chest-flap', yoke='horizontal', "
            "cuffs='banded', and stitching={style:'double', color:'#d97706'} (tobacco/gold contrast topstitching). "
            "Contrast corduroy-style collar (dark brown on tan/duck canvas, charcoal on olive)."
        ),
    ),
    ConstraintDoc(
        slug="recipe-heavyweight-streetwear-tee",
        category="construction-recipe",
        title="Heavyweight Boxy Streetwear Tee Construction",
        content=(
            "Build modern heavyweight streetwear tees with garment='tshirt', fit='boxy' or 'oversized', "
            "sleeves='short', sleeveCut='dropped', collar='crew', hem='straight', and optional "
            "stitching={style:'double'} for coverstitch detail. Pair with minimal left-chest branding on the front "
            "and a bold graphic + tracked-out display typography on the back."
        ),
    ),
    ConstraintDoc(
        slug="recipe-half-zip-fleece",
        category="construction-recipe",
        title="Half-Zip / Quarter-Zip Technical Fleece Construction",
        content=(
            "Build half-zip outdoor/streetwear fleeces with garment='crewneck', fit='oversized' or 'boxy', "
            "collar='mock', closure='half-zip', pocket='kangaroo' or 'welt', yoke='v-yoke' or 'horizontal' in a "
            "contrast panel color, and stitching={style:'flatlock'} along structural seams."
        ),
    ),
    ConstraintDoc(
        slug="recipe-motorsport-cut-and-sew",
        category="construction-recipe",
        title="Motorsport / Paneled Track Top with Custom Garment Code",
        content=(
            "Build motorsport and paneled track jackets with garment='jacket', fit='athletic' or 'boxy', "
            "collar='mock', closure='full-zip', stitching={style:'piping', color:accent}. Use addGarmentPart "
            "with clipTo='torso' or 'sleeves' to author asymmetric diagonal color-block panels (kind='panel'), "
            "racing stripes (kind='trim'), and contrast cut-and-sew seams (kind='stitch')."
        ),
    ),
    ConstraintDoc(
        slug="recipe-raglan-baseball",
        category="construction-recipe",
        title="Vintage Raglan / Baseball Tee Construction",
        content=(
            "Build classic baseball tees with garment='tshirt', sleeves='three-quarter', sleeveCut='raglan', "
            "collar='crew', hem='curved'. Color sleeves and collar in a bold contrast accent against a white "
            "or heather-cream torso."
        ),
    ),
    ConstraintDoc(
        slug="colorway-harmony",
        category="color-theory",
        title="Multi-Panel Colorway Discipline",
        content=(
            "Keep colorways cohesive with 1 base fabric + 1-2 accent panel colors (e.g., body + sleeves/yoke + "
            "subtle cuff/collar/placket tie-in). Reuse colors from existing artwork or panel accents for typography "
            "and topstitching instead of introducing unrelated colors."
        ),
    ),
    ConstraintDoc(
        slug="custom-garment-code-safety",
        category="construction-constraint",
        title="Clipped Custom Garment Part Geometry",
        content=(
            "When authoring custom cut-and-sew panels via addGarmentPart in the 600x700 canvas, always set "
            "clipTo='torso', 'sleeves', or 'garment' so shapes clip cleanly to the garment silhouette. "
            "Pair filled panels (kind='panel') with matching dashed seam lines (kind='stitch') for realistic "
            "factory construction."
        ),
    ),
]
