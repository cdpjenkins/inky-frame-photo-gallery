// The SLIDESHOW instruction (story 0023): tells a photo frame to cycle through the selected photos.
// Its form is "SLIDESHOW <minutes>", where <minutes> is the time between changes.

import { isAttemptedInstruction } from './attemptedInstruction';

const MIN_MINUTES = 1;
const MAX_MINUTES = 240;

export const MALFORMED_SLIDESHOW_MESSAGE =
  `A SLIDESHOW instruction must be in the form "SLIDESHOW <minutes>", where minutes is a whole number from ${MIN_MINUTES} to ${MAX_MINUTES}.`;

export function slideshowInstructionFor(minutes: string): string {
  return `SLIDESHOW ${minutes}`;
}

function isAllowedInterval(minutes: number): boolean {
  return minutes >= MIN_MINUTES && minutes <= MAX_MINUTES;
}

function hasSlideshowFormat(text: string): boolean {
  const minutes = text.match(/^SLIDESHOW (\d+)$/)?.[1];
  return minutes !== undefined && isAllowedInterval(Number(minutes));
}

export function isMalformedSlideshowInstruction(text: string): boolean {
  return isAttemptedInstruction('SLIDESHOW', text) && !hasSlideshowFormat(text);
}
