// An option nobody reads must stop the run, not be passed over: refuse(what, rest) with the options that are left when all known ones are taken out
export const refuse = (what, rest) => { const k = Object.keys(rest ?? {}); if (k.length) throw new Error(`${what}: no option called ${k.join(', ')}`); };
