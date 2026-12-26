// Landing animations use transforms and opacity only (no layout or drag gestures),
// keeping MeasureLayout and drag out of the public homepage bundle.
export { domAnimation as default } from 'motion/react';
