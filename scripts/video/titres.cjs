// Titres repris du mode d’emploi : la vidéo, le lecteur et les fiches portent toujours le même nom.
require('../../public/guide-data.js')
exports.titles=Object.fromEntries(Object.entries(globalThis.LOGIS_GUIDE).map(([k,g])=>[k,Object.fromEntries(g.parties.flatMap(p=>p[1]).map(c=>[c[0],c[2]]))]))
