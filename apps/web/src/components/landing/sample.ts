// What the landing page's bars stand for. The class is invented.

export interface SampleQuestion {
  prompt: string;
  answer: string;
  /** Each mark, and the words in the answer that earn it. */
  points: { text: string; words: RegExp }[];
}

/** The cards due today: the first and weakest bars. */
export const CARDS: [string, string][] = [
  [
    'What is osmosis?',
    'The net movement of water from a dilute solution to a more concentrated one, through a partially permeable membrane.',
  ],
  ['What do ribosomes do?', 'They make proteins.'],
  ['What is a gene?', 'A short section of DNA that codes for a protein.'],
  ['Which blood vessels carry blood away from the heart?', 'Arteries.'],
  [
    'What is a vaccine made from?',
    'Usually a dead or inactive form of a pathogen, or part of one.',
  ],
  ['Where does most of aerobic respiration happen?', 'In the mitochondria.'],
  [
    'What does insulin do?',
    'It makes cells take in glucose, which lowers the amount in the blood.',
  ],
  ['What is a community?', 'All the populations living in the same habitat.'],
];
export const TERMS = [
  'Osmosis',
  'Ribosomes',
  'Genes',
  'Arteries',
  'Vaccines',
  'Mitochondria',
  'Insulin',
  'Communities',
  ...'Active transport,Meiosis,Glucagon,Limiting factors,Transpiration,Phagocytes,Reflex arc,Menstrual cycle,Decomposers,Anaerobic respiration,Oxygen debt,Statins,Genetic engineering,Selective breeding,Carbon cycle,Alleles,Punnett squares,Homozygous,Heterozygous,Translocation,Phloem,Xylem,Guard cells,Stomata,Antibodies,Antitoxins,Antibiotic resistance,Placebos,Double-blind trials,Coronary arteries,Stents,Benign tumours,Malignant tumours,Risk factors,Synapses,Motor neurones,Sensory neurones,Relay neurones,FSH,LH,Oestrogen,Progesterone,Adrenaline,Thyroxine,Negative feedback,Type 1 diabetes,Type 2 diabetes,Biodiversity,Quadrats,Transects,Abiotic factors,Biotic factors,Interdependence,Food chains,Water cycle,Deforestation,Global warming,Natural selection,Evolution,Fossils,Extinction,Classification,Binomial names,Chromosomes,DNA,Mitosis,Stem cells,Diffusion,Magnification,Microscopes,Cell membrane,Cell wall,Chloroplasts,Vacuole,Cytoplasm,Nucleus,Enzymes,Active site,Amylase,Protease,Lipase,Bile,Villi,Alveoli,Capillaries,Veins,Red blood cells,Plasma,Photosynthesis,Glucose'.split(
    ',',
  ),
];
export const PAPER: SampleQuestion[] = [
  {
    prompt: 'Explain why an enzyme stops working above its optimum temperature.',
    answer:
      'The heat denatures the enzyme. Its active site changes shape, which means the substrate no longer fits.',
    points: [
      { text: 'The enzyme denatures', words: /denatur/i },
      { text: 'The active site changes shape', words: /active site/i },
      { text: 'The substrate no longer fits', words: /substrate/i },
    ],
  },
  {
    prompt: 'Describe how the lungs are adapted for gas exchange.',
    answer:
      'There are millions of alveoli, so the surface area is very large. The walls are really thin.',
    points: [
      { text: 'Alveoli give a large surface area', words: /surface area/i },
      { text: 'Walls one cell thick, so a short distance to diffuse', words: /walls/i },
      {
        text: 'A good blood supply keeps the concentration gradient steep',
        words: /blood|gradient/i,
      },
    ],
  },
];
export const PUPILS =
  'Amira,Ben,Chloe,Dev,Ella,Finn,Grace,Hugo,Isla,Jay,Kai,Leah,Max,Nadia,Omar,Priya,Ruby,Sam,Tess,Zane'.split(
    ',',
  );
export const TOPICS = ['Cells', 'Enzymes', 'Digestion', 'Genetics', 'Respiration'];
const EASE = [0.88, 0.76, 0.7, 0.43, 0.66],
  ABLE = [6, -4, 2, 9, 3, -9, 7, 0, 5, -6, -34, 4, 1, 8, -30, 10, 2, -26, 3, -2];
export const SCORES = PUPILS.map((_, p) =>
  EASE.map((e, q) =>
    Math.min(
      1,
      Math.max(
        0,
        Math.round((e + ABLE[p]! / 100 + (((p * 37 + q * 53) % 41) - 20) / 100) * 10) / 10,
      ),
    ),
  ),
);
/** The cards lying over the opening: their bar, the question, its answer, and where they lie. */
export const LOOSE: [number, string, string, number, number, number][] = [
  [
    56,
    'What is a quadrat used for?',
    'Estimating how many of a species live in an area.',
    52,
    43,
    -5,
  ],
  [73, 'What does mitosis make?', 'Two genetically identical cells.', 65, 15, 4],
  [84, 'What are enzymes made of?', 'Protein.', 70, 45, -3],
  [96, 'Where does photosynthesis happen?', 'In the chloroplasts.', 82, 22, 6],
];
