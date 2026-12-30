// What toKeyx adds to a slide for Keynote only, named by an object's identifier so that fromKeyx takes it off again: the room around a text,
// and the lines and numbers of a chart's axes.
const size = (value) => String(Math.round(value * 75));

/** The identifier of a text whose box `own` was written as `given`: the room at its left, right and foot, in hundredths of a point. */
export const roomId = (number, own, given) => `text-${number}-room-${size(own.x - given.x)}-${size(given.x + given.width - own.x - own.width)}-${size(given.height - own.height)}`;

/** The room an identifier names, or undefined. */
export function roomOf(identifier) {
  const found = /^text-\d+-room-(\d{1,6})-(\d{1,6})-(\d{1,6})$/.exec(identifier ?? '');
  return found && { left: found[1] / 100, right: found[2] / 100, foot: found[3] / 100 };
}

/** A box without its room. A turned box turns around its middle, which moves with the room. */
export function withoutRoom(box, room) {
  if (!box || !room || box.width <= room.left + room.right || box.height <= room.foot) return box;
  const angle = (box.rotation ?? 0) * Math.PI / 180, x = (room.left - room.right) / 2, y = -room.foot / 2, width = box.width - room.left - room.right, height = box.height - room.foot;
  const middle = { x: box.x + box.width / 2 + x * Math.cos(angle) - y * Math.sin(angle), y: box.y + box.height / 2 + x * Math.sin(angle) + y * Math.cos(angle) };
  return { ...box, x: middle.x - width / 2, y: middle.y - height / 2, width, height };
}

/** The identifier of a line or number that stands for a chart's axis. */
export const axisId = (number) => `chart-axis-${number}`;
export const isAxisPart = (identifier) => /^chart-axis-\d+$/.test(identifier ?? '');
