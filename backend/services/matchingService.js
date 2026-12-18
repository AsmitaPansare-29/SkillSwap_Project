/**
 * services/matchingService.js
 *
 * A simple, explainable, RULE-BASED matching algorithm (no ML).
 *
 * Scoring (capped at 100):
 *   +50  the other user teaches a skill I want to learn
 *   +30  I teach a skill the other user wants to learn (mutual exchange bonus)
 *   +10  our availability overlaps on at least one day/time window
 *   +10  the other user has a good rating (>= 4.0 average, with at least 1 rating)
 *
 * This file only computes scores from data already loaded by the caller -
 * it does not run its own SQL, which keeps it easy to unit test and explain.
 */

const WEIGHTS = {
  THEY_TEACH_WHAT_I_WANT: 50,
  I_TEACH_WHAT_THEY_WANT: 30,
  AVAILABILITY_OVERLAP: 10,
  GOOD_RATING: 10,
};

const GOOD_RATING_THRESHOLD = 4.0;

/**
 * @param {number[]} aTeaches - skill IDs user A teaches
 * @param {number[]} aWants   - skill IDs user A wants to learn
 * @param {Array<{day_of_week,start_time,end_time}>} aAvailability
 * @param {object} candidate  - { userId, teaches: number[], wants: number[], availability: [], ratingAvg, ratingCount, name, ... }
 * @returns {{score:number, reasons:string[], theyTeachYouWant:number[], youTeachTheyWant:number[], isMutualExchange:boolean}}
 */
function scoreMatch(aTeaches, aWants, aAvailability, candidate) {
  const bTeaches = candidate.teaches || [];
  const bWants = candidate.wants || [];
  const bAvailability = candidate.availability || [];

  const theyTeachYouWant = bTeaches.filter((skillId) => aWants.includes(skillId));
  const youTeachTheyWant = aTeaches.filter((skillId) => bWants.includes(skillId));

  let score = 0;
  const reasons = [];

  if (theyTeachYouWant.length > 0) {
    score += WEIGHTS.THEY_TEACH_WHAT_I_WANT;
    reasons.push('This person can teach you a skill you want to learn');
  }

  if (youTeachTheyWant.length > 0) {
    score += WEIGHTS.I_TEACH_WHAT_THEY_WANT;
    reasons.push('You can teach them a skill they want to learn');
  }

  const isMutualExchange = theyTeachYouWant.length > 0 && youTeachTheyWant.length > 0;
  if (isMutualExchange) {
    reasons.push('You can teach each other (two-way skill exchange)');
  }

  if (hasOverlap(aAvailability, bAvailability)) {
    score += WEIGHTS.AVAILABILITY_OVERLAP;
    reasons.push('Your availability overlaps');
  }

  const candidateRating = Number(candidate.ratingAvg) || 0;
  const candidateRatingCount = Number(candidate.ratingCount) || 0;
  if (candidateRatingCount > 0 && candidateRating >= GOOD_RATING_THRESHOLD) {
    score += WEIGHTS.GOOD_RATING;
    reasons.push('Good user rating');
  }

  score = Math.min(score, 100);

  return { score, reasons, theyTeachYouWant, youTeachTheyWant, isMutualExchange };
}

/**
 * Checks whether two lists of availability windows overlap on the same day.
 * Simple string time comparison works because times are stored as HH:MM:SS.
 */
function hasOverlap(availabilityA, availabilityB) {
  for (const a of availabilityA) {
    for (const b of availabilityB) {
      if (a.day_of_week !== b.day_of_week) continue;
      const overlaps = a.start_time < b.end_time && b.start_time < a.end_time;
      if (overlaps) return true;
    }
  }
  return false;
}

module.exports = { scoreMatch, hasOverlap, WEIGHTS, GOOD_RATING_THRESHOLD };
