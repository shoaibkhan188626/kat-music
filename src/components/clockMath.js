// Pure clock-hand angles (AUR-UI-001), degrees clockwise from twelve.
const handAngles = (date) => {
  const s = date.getSeconds() + date.getMilliseconds() / 1000;
  const m = date.getMinutes() + s / 60;
  const h = (date.getHours() % 12) + m / 60;
  return {hour: h * 30, minute: m * 6, second: s * 6};
};
module.exports = {handAngles};
