export const zone = 'Africa/Gaborone';
const parts = (date, timeZone = zone) => Object.fromEntries(new Intl.DateTimeFormat('en-US', {timeZone, year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', second:'2-digit', hourCycle:'h23'}).formatToParts(date).filter(x => x.type !== 'literal').map(x => [x.type, Number(x.value)]));
const zonedInstant = (year, month, day, hour) => {
  const wanted = Date.UTC(year, month - 1, day, hour);
  let instant = wanted;
  for (let i = 0; i < 3; i++) {
    const p = parts(new Date(instant));
    const shown = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    instant += wanted - shown;
  }
  return new Date(instant);
};
export function schedule(now = new Date()) {
  const p = parts(now);
  const minutes = p.hour * 60 + p.minute;
  const ticketOpens = zonedInstant(p.year, p.month, p.day, 19);
  const serviceStarts = zonedInstant(p.year, p.month, p.day, 20);
  const serviceEnds = zonedInstant(p.year, p.month, p.day, 21);
  const nextDay = new Date(Date.UTC(p.year, p.month - 1, p.day + 1));
  return {
    officeOpen: minutes >= 1200 && minutes < 1260,
    ticketsOpen: minutes >= 1140 && minutes < 1260,
    ticketOpensAt: (minutes < 1140 ? ticketOpens : zonedInstant(nextDay.getUTCFullYear(), nextDay.getUTCMonth() + 1, nextDay.getUTCDate(), 19)).toISOString(),
    serviceStartsAt: (minutes < 1260 ? serviceStarts : zonedInstant(nextDay.getUTCFullYear(), nextDay.getUTCMonth() + 1, nextDay.getUTCDate(), 20)).toISOString(),
    serviceEndsAt: serviceEnds.toISOString(),
    localDay: `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`
  };
}
