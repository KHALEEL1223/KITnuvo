import { choose, makeCards, toLines } from "./make";
import { dayKey, dayStart, DAY } from "./srs";
import { addSubject, fromDraft, uid, type Note } from "./store";

const CELLS = `# The cell
The cell is the smallest unit of life. All living things are made of one or more cells.
Cells were discovered by Robert Hooke in 1665.
The nucleus is the part of the cell that holds the DNA. Mitochondria are the parts of the cell that release energy from food.
Cell membrane: a thin layer that controls what enters and leaves the cell
There are two types of cell: plant cells and animal cells.
Only plant cells have:
- a cell wall
- chloroplasts
- a large vacuole
The jelly inside the cell is called cytoplasm.
DNA stands for deoxyribonucleic acid. Human body cells have 46 chromosomes.`;
const PLANTS = `# Photosynthesis
Photosynthesis is the process by which green plants make food using sunlight, water and carbon dioxide.
It takes place in the chloroplasts of leaf cells. Chlorophyll is the green pigment that absorbs light.
Leaves look green because chlorophyll reflects green light.
Stomata: tiny pores, mostly on the underside of a leaf, that let gases in and out
Word equation: carbon dioxide + water → glucose + oxygen
Plants store extra glucose as starch.

# Transpiration
Transpiration is the loss of water vapour from the leaves of a plant.
The vessels that carry water up from the roots are called xylem. The vessels that carry sugar around the plant are called phloem.
Transpiration is faster on windy days because moving air carries water vapour away from the leaf.`;

export function sampleSubject() {
  const notes: Note[] = [["The cell", CELLS], ["How plants live", PLANTS]].map(([title, t], i) => ({ id: uid(), title, at: Date.now() + i, lines: toLines(t) }));
  const cards = notes.flatMap((n) => choose(makeCards(n.lines), 14).map((d) => fromDraft(d, n.id)));
  return addSubject("Biology (sample)", { notes, cards, exam: dayKey(dayStart() + 10 * DAY + 36e5), sample: true });
}
