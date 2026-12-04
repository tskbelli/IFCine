// Termos completos e expressões, sem distinção de acentos ou maiúsculas.
// Evite raízes genéricas (ex.: "puta" não deve bloquear "disputa").
// Termos de identidade e críticas como "ruim", "péssimo" e "racista" não são proibidos por si só.
export const blacklistAvaliacoes = [
    // Palavrões e abreviações.
    'porra', 'porras', 'merda', 'merdas', 'merdinha', 'merdoso', 'merdosa',
    'bosta', 'bostas', 'bostinha', 'bostoso', 'bostosa', 'bostil',
    'caralho', 'caralhos', 'caralhinho', 'carai', 'caray', 'krl', 'crl',
    'cacete', 'cacetes', 'buceta', 'bucetas', 'boceta', 'bocetas', 'xota', 'xoxota',
    'cu', 'cus', 'cuzao', 'cuzoes', 'cuzona', 'cuzonas', 'cuzinho', 'arrombado', 'arrombada',
    'arrombados', 'arrombadas', 'corno', 'corna', 'cornos', 'cornuda', 'cornudo',
    'puta', 'putas', 'putinha', 'putinhas', 'putaria', 'putarias', 'puto', 'putos',
    'filho da puta', 'filha da puta', 'filhos da puta', 'fdp', 'fdps', 'pqp',
    'puta que pariu', 'foda', 'fodas', 'foder', 'fodase', 'foda se', 'fode',
    'fodeu', 'fodido', 'fodida', 'fodidos', 'fodidas', 'fodendo', 'fodao', 'fudido',
    'fudida', 'fuder', 'fudeu', 'fudendo', 'vai se foder', 'vsf', 'vtnc', 'tnc',
    'vai tomar no cu', 'tomar no cu', 'pnc', 'sua piranha', 'piranha imunda', 'vadia', 'vadias',
    'vagabundo', 'vagabunda', 'vagabundos', 'vagabundas',
    // Insultos e ofensas.
    'imbecil', 'imbecis', 'imbecilidade', 'idiota', 'idiotas', 'otario', 'otaria',
    'otarios', 'otarias', 'babaca', 'babacas', 'cretino', 'cretina', 'cretinos',
    'cretinas', 'desgracado', 'desgracada', 'desgracados', 'desgracadas', 'escroto',
    'escrota', 'escrotos', 'escrotas', 'canalha', 'canalhas', 'energúmeno', 'energúmena',
    'retardado', 'retardada', 'retardados', 'retardadas', 'mongoloide', 'mongoloides', 'estupido', 'estupida', 'estupidos', 'estupidas',
    'seu burro', 'sua burra', 'seu lixo', 'sua inutil', 'seu inutil', 'seu merdinha',
    // Ofensas discriminatórias e expressões de ódio.
    'preto imundo', 'negro imundo', 'preta imunda', 'negra imunda', 'macaco imundo',
    'macaca imunda', 'crioulo', 'crioula', 'crioulinho', 'neguinho imundo',
    'viado', 'viados', 'veado imundo', 'viadinho', 'viadinha', 'bichinha', 'boiola',
    'boiolas', 'baitola', 'baitolas', 'sapatão', 'sapatona', 'traveco', 'travecos',
    'mulher lixo', 'mulher nao presta', 'lugar de mulher e na cozinha',
    'nordestino imundo', 'paraiba imundo', 'gringo imundo', 'estrangeiro imundo',
    'volta para sua terra', 'volte para seu pais', 'judeu imundo', 'muçulmano imundo',
    'racinha inferior', 'raça inferior', 'raça imunda', 'viva a supremacia branca',
    'heil hitler', 'sieg heil', 'morte aos gays', 'morte aos negros', 'morte aos judeus',
    // Ameaças e incentivo direto à violência (não palavras isoladas como "morte").
    'vou te matar', 'vou matar voce', 'vou te espancar',
    'vou te estuprar', 'vou te quebrar', 'vou acabar com voce', 'vou te dar um tiro',
    'vou te dar uma surra', 'vou te perseguir', 'vou te atacar', 'vou te esfaquear',
    'merece morrer', 'merecem morrer', 'tem que morrer', 'tem que ser morto',
    'tem que ser morta', 'mate todos os', 'matem todos os', 'mate se', 'se mate',
    'vai se matar', 'vai morrer seu', 'espero que voce morra', 'morra seu',
    // Algumas ofensas em inglês frequentes na internet.
    'fuck', 'fucking', 'fucker', 'motherfucker', 'shit', 'bitch', 'asshole',
    'nigger', 'faggot', 'kike', 'kill yourself', 'go kill yourself'
];

// Máscaras comuns em que um ou mais caracteres foram substituídos por asteriscos.
// Entradas explícitas evitam transformar qualquer palavra com símbolos em uma ofensa.
export const mascarasAvaliacoes = [
    'p*ta', 'p**a', 'p*taria', 'p*rra', 'p**ra', 'm*rda', 'm**da', 'm*rd*',
    'b*sta', 'b**ta', 'c*ralho', 'car*lho', 'car***o', 'c**alho', 'c*r*lh*',
    'f*da', 'f*d*', 'f*der', 'f**er', 'f*dido', 'fd*', 'f*p', 'p*p',
    'c*zão', 'c*z*o', 'b*ceta', 'b*c*ta', 'v*ado', 'v*ad*', 'id*ota',
    'imb*cil', 'bab*ca', 'arromb*do', 'desgraç*do', 'f*ck', 'b*tch', 'sh*t'
];
