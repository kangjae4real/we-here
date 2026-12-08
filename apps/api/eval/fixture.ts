import type { ChatSummary } from '../src/core/chat.js';
import type { LocalDate } from '../src/core/domain.js';

/**
 * A fixed room for the chat evaluation, in the shape `toChatSummary` builds. Two near-misses: the
 * earliest one (잠실, uncertain time zone) is not the closest one (성수동2가), so the answers have
 * to read dates rather than order.
 */
export const SUMMARY: ChatSummary = {
  people: [
    {
      key: 'a',
      name: '민석1',
      photoCount: 412,
      from: '2022-03-05',
      to: '2025-01-19',
    },
    {
      key: 'b',
      name: '민석2',
      photoCount: 388,
      from: '2022-07-16',
      to: '2025-01-12',
    },
  ],
  metOn: '2024-09-01' as LocalDate,
  photos: { count: 800, from: '2022-03-05', to: '2025-01-19' },
  encounters: [
    {
      id: 'E-ea1ejq',
      place: '성수동2가',
      at: '2024-05-11 14:10',
      distanceM: 152,
      gapMin: 35,
      uncertain: false,
    },
    {
      id: 'E-r8t2vn',
      place: '잠실동',
      at: '2023-12-24 18:05',
      distanceM: 231,
      gapMin: 48,
      uncertain: true,
    },
  ],
  closest: [],
  samePlaces: [
    {
      id: 'P-7qk2mz',
      place: '연남동',
      a: '2023-04-02 13:20',
      b: '2023-04-16 15:40',
      gapMin: 20180,
      sameDay: false,
    },
  ],
  sameDays: [
    {
      date: '2024-06-08',
      a: ['12:00 여의도동', '19:10 동교동'],
      b: ['13:30 성수동1가'],
    },
  ],
  favoritesBeforeMet: {
    a: [
      { place: '동교동', days: 14 },
      { place: '성수동2가', days: 6 },
    ],
    b: [
      { place: '여의도동', days: 11 },
      { place: '성수동2가', days: 5 },
    ],
  },
  months: [
    { month: '2024-05', a: 31, b: 22 },
    { month: '2024-06', a: 18, b: 27 },
  ],
  afterMet: { from: '2024-09-01' as LocalDate, dayCount: 41, placeCount: 17 },
  places: [
    { id: 'P-wydmdf9', place: '성수동1가', days: 9 },
    { id: 'P-m2x8qa', place: '망원동', days: 5 },
  ],
};
