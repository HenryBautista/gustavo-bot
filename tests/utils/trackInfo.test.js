const { formatDuration } = require('../../src/utils/trackInfo');

test.each([
  [1024, '17:04'],
  [3725, '1:02:05'],
  [59.9, '0:59'],
  [0, null],
  [undefined, null],
])('formatDuration(%p) → %p', (input, expected) => {
  expect(formatDuration(input)).toBe(expected);
});
