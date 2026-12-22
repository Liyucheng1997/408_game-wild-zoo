// 游戏数据：物种、植物、建筑、员工

// terrain：各地形适宜度（0~1）；waterNeed：所需水域占比；swim：会游泳
// space：首只所需格数，spacePer：每多一只所需格数；group：舒适群体规模
// fol：所需同生态植物密度（每格）；star：解锁所需星级；cc：所需保育点数
export const SPECIES = {
  capybara: {
    name: '水豚', icon: '🦫', price: 1200, cc: 0, star: 0, diet: 'herb', biome: 'wetland', region: '南美洲',
    terrain: { grass: 1, dirt: 0.8, sand: 0.6, savanna: 0.6, snow: 0 }, waterNeed: 0.15, swim: true,
    space: 10, spacePer: 2, group: [2, 10], fol: 0.1, appeal: 52, walk: 0.7, run: 2.8,
    adult: 4, gest: 2, life: 90, gentle: true, desc: '世界上最大的啮齿动物，情绪稳定得让人羡慕。几乎能和任何食草动物做朋友。',
  },
  deer: {
    name: '梅花鹿', icon: '🦌', price: 1600, cc: 0, star: 0, diet: 'herb', biome: 'forest', region: '东亚',
    terrain: { grass: 1, dirt: 0.8, savanna: 0.7, sand: 0.4, snow: 0.5 }, waterNeed: 0, swim: false,
    space: 12, spacePer: 3, group: [3, 10], fol: 0.15, appeal: 50, walk: 1.1, run: 5,
    adult: 4, gest: 3, life: 100, gentle: true, desc: '身上的白斑像落在皮毛上的梅花。雄鹿每年都会换一对新的角。',
  },
  peacock: {
    name: '蓝孔雀', icon: '🦚', price: 2200, cc: 0, star: 1, diet: 'herb', biome: 'forest', region: '南亚',
    terrain: { grass: 1, dirt: 0.9, sand: 0.6, savanna: 0.8, snow: 0 }, waterNeed: 0, swim: false,
    space: 8, spacePer: 2, group: [2, 8], fol: 0.15, appeal: 62, walk: 0.6, run: 2.2,
    adult: 4, gest: 2, life: 90, gentle: true, desc: '雄孔雀开屏时会抖动一百多根尾羽，沙沙作响，只为让对方多看一眼。',
  },
  redpanda: {
    name: '小熊猫', icon: '🦝', price: 5200, cc: 10, star: 1, diet: 'herb', biome: 'forest', region: '喜马拉雅',
    terrain: { grass: 1, dirt: 0.7, snow: 0.7, savanna: 0.3, sand: 0.1 }, waterNeed: 0, swim: false,
    space: 9, spacePer: 3, group: [1, 4], fol: 0.25, appeal: 95, walk: 0.6, run: 2.2,
    adult: 5, gest: 3, life: 100, gentle: true, desc: '受到惊吓时会站起来举高双手，努力让自己看上去很凶。并没有人被吓到。',
  },
  snowleopard: {
    name: '雪豹', icon: '🐆', price: 10000, cc: 45, star: 2, diet: 'carn', biome: 'tundra', region: '青藏高原',
    terrain: { snow: 1, dirt: 0.6, grass: 0.4, sand: 0.2, savanna: 0.1 }, waterNeed: 0, swim: false,
    space: 18, spacePer: 7, group: [1, 3], fol: 0.08, appeal: 105, walk: 0.95, run: 4.8,
    adult: 6, gest: 4, life: 110, desc: '“雪山之王”，尾巴几乎和身体一样长，睡觉时用来当围巾。',
  },
  rhino: {
    name: '白犀牛', icon: '🦏', price: 13000, cc: 60, star: 3, diet: 'herb', biome: 'savanna', region: '非洲',
    terrain: { savanna: 1, dirt: 0.95, grass: 0.8, sand: 0.6, snow: 0 }, waterNeed: 0.05, swim: false,
    space: 26, spacePer: 9, group: [1, 4], fol: 0.08, appeal: 98, walk: 0.95, run: 4,
    adult: 7, gest: 5, life: 130, desc: '看似盔甲的皮肤其实很怕晒，每天都要泡一次泥浴。北白犀如今只剩下两头。',
  },
  zebra: {
    name: '平原斑马', icon: '🦓', price: 2500, cc: 0, star: 0, diet: 'herb', biome: 'savanna', region: '非洲',
    terrain: { savanna: 1, grass: 0.85, dirt: 0.6, sand: 0.5, snow: 0 }, waterNeed: 0, swim: false,
    space: 14, spacePer: 4, group: [3, 10], fol: 0.08, appeal: 55, walk: 1.3, run: 5.5,
    adult: 5, gest: 3, life: 120, gentle: true, desc: '群居的草原动物，喜欢开阔的稀树草原。每只的条纹都独一无二。',
  },
  lion: {
    name: '非洲狮', icon: '🦁', price: 6000, cc: 0, star: 0, diet: 'carn', biome: 'savanna', region: '非洲',
    terrain: { savanna: 1, sand: 0.8, dirt: 0.7, grass: 0.55, snow: 0 }, waterNeed: 0, swim: false,
    space: 16, spacePer: 5, group: [2, 6], fol: 0.1, appeal: 90, walk: 1.1, run: 5,
    adult: 6, gest: 4, life: 110, desc: '草原之王，以家族“狮群”生活。雄狮拥有醒目的鬃毛。',
  },
  kangaroo: {
    name: '红袋鼠', icon: '🦘', price: 3000, cc: 0, star: 0, diet: 'herb', biome: 'outback', region: '大洋洲',
    terrain: { sand: 1, dirt: 1, savanna: 0.8, grass: 0.5, snow: 0 }, waterNeed: 0, swim: false,
    space: 14, spacePer: 3, group: [3, 10], fol: 0.08, appeal: 60, walk: 2.2, run: 6,
    adult: 5, gest: 3, life: 100, gentle: true, desc: '用强壮的后腿跳跃前进，来自澳大利亚内陆的红土荒原。',
  },
  flamingo: {
    name: '火烈鸟', icon: '🦩', price: 1800, cc: 0, star: 0, diet: 'herb', biome: 'wetland', region: '非洲',
    terrain: { sand: 1, dirt: 0.8, grass: 0.6, savanna: 0.5, snow: 0 }, waterNeed: 0.25, swim: true,
    space: 8, spacePer: 1.5, group: [5, 16], fol: 0.12, appeal: 45, walk: 0.9, run: 2.5,
    adult: 4, gest: 2, life: 90, gentle: true, desc: '粉红色的涉禽，喜欢成群在浅水中觅食，常单腿站立休息。',
  },
  penguin: {
    name: '帝企鹅', icon: '🐧', price: 3500, cc: 0, star: 1, diet: 'carn', biome: 'tundra', region: '南极',
    terrain: { snow: 1, sand: 0.3, dirt: 0.15, grass: 0.1, savanna: 0 }, waterNeed: 0.3, swim: true,
    space: 10, spacePer: 1.5, group: [4, 14], fol: 0.04, appeal: 70, walk: 0.5, run: 1.2,
    adult: 4, gest: 3, life: 90, gentle: true, desc: '世界上最大的企鹅，陆地上摇摇摆摆，水中却是游泳健将。',
  },
  hippo: {
    name: '河马', icon: '🦛', price: 7000, cc: 15, star: 1, diet: 'herb', biome: 'wetland', region: '非洲',
    terrain: { dirt: 1, grass: 0.8, sand: 0.6, savanna: 0.5, snow: 0 }, waterNeed: 0.35, swim: true,
    space: 18, spacePer: 6, group: [2, 6], fol: 0.08, appeal: 75, walk: 0.9, run: 3.5,
    adult: 6, gest: 4, life: 120, desc: '白天大部分时间泡在水里，需要大面积水域的庞然大物。',
  },
  tiger: {
    name: '孟加拉虎', icon: '🐅', price: 8000, cc: 15, star: 1, diet: 'carn', biome: 'forest', region: '亚洲',
    terrain: { grass: 1, dirt: 0.9, savanna: 0.5, sand: 0.3, snow: 0.1 }, waterNeed: 0.1, swim: true,
    space: 18, spacePer: 6, group: [1, 3], fol: 0.22, appeal: 92, walk: 1.1, run: 5.5,
    adult: 6, gest: 4, life: 110, desc: '独居的森林猎手，喜欢茂密的植被，也很爱游泳。',
  },
  giraffe: {
    name: '长颈鹿', icon: '🦒', price: 9000, cc: 30, star: 2, diet: 'herb', biome: 'savanna', region: '非洲',
    terrain: { savanna: 1, grass: 0.8, sand: 0.6, dirt: 0.6, snow: 0 }, waterNeed: 0, swim: false,
    space: 24, spacePer: 8, group: [2, 6], fol: 0.12, appeal: 85, walk: 1.2, run: 4.5,
    adult: 7, gest: 5, life: 130, gentle: true, desc: '地球上最高的动物，用长长的脖子取食树梢的嫩叶。',
  },
  polarbear: {
    name: '北极熊', icon: '🐻‍❄️', price: 11000, cc: 40, star: 2, diet: 'carn', biome: 'tundra', region: '北极',
    terrain: { snow: 1, dirt: 0.3, sand: 0.2, grass: 0.1, savanna: 0 }, waterNeed: 0.25, swim: true,
    space: 22, spacePer: 8, group: [1, 3], fol: 0.05, appeal: 95, walk: 1.0, run: 4,
    adult: 7, gest: 5, life: 120, desc: '冰原上的霸主，需要雪地与冰冷的深水。',
  },
  elephant: {
    name: '非洲象', icon: '🐘', price: 15000, cc: 80, star: 3, diet: 'herb', biome: 'savanna', region: '非洲',
    terrain: { savanna: 1, dirt: 0.9, sand: 0.8, grass: 0.7, snow: 0 }, waterNeed: 0.08, swim: false,
    space: 36, spacePer: 12, group: [2, 6], fol: 0.1, appeal: 105, walk: 1.0, run: 3.5,
    adult: 8, gest: 6, life: 160, gentle: true, desc: '陆地上最大的动物，聪明而重感情，需要非常大的空间。',
  },
  panda: {
    name: '大熊猫', icon: '🐼', price: 18000, cc: 100, star: 3, diet: 'herb', biome: 'forest', region: '亚洲',
    terrain: { grass: 1, dirt: 0.8, savanna: 0.3, sand: 0.2, snow: 0.3 }, waterNeed: 0, swim: false,
    space: 16, spacePer: 6, group: [1, 3], fol: 0.25, appeal: 115, walk: 0.7, run: 2.5,
    adult: 7, gest: 5, life: 120, needsBamboo: true, gentle: true, desc: '国宝！几乎只吃竹子，栖息地里一定要种上竹林。',
  },
};
export const SPECIES_KEYS = Object.keys(SPECIES);

export const BIOMES = {
  savanna: '非洲草原', wetland: '湿地', tundra: '冰原', forest: '温带森林', outback: '澳洲荒原', any: '通用', deco: '装饰',
};

// 植物与岩石
export const FOLIAGE = {
  acacia: { name: '金合欢树', icon: '🌳', price: 150, biome: 'savanna', r: 1.4 },
  tallgrass: { name: '象草丛', icon: '🌾', price: 30, biome: 'savanna', r: 0.4 },
  oak: { name: '阔叶树', icon: '🌲', price: 140, biome: 'forest', r: 1.4 },
  bamboo: { name: '竹林', icon: '🎋', price: 90, biome: 'forest', r: 0.8 },
  fern: { name: '蕨类', icon: '🌿', price: 30, biome: 'forest', r: 0.4 },
  pine: { name: '云杉', icon: '🌲', price: 130, biome: 'tundra', r: 1.1 },
  icerock: { name: '冰岩', icon: '🧊', price: 90, biome: 'tundra', r: 0.9 },
  reeds: { name: '芦苇', icon: '🌾', price: 25, biome: 'wetland', r: 0.4 },
  palm: { name: '棕榈树', icon: '🌴', price: 160, biome: 'wetland', r: 1.0 },
  eucalyptus: { name: '桉树', icon: '🌳', price: 140, biome: 'outback', r: 1.2 },
  spinifex: { name: '鬣刺草', icon: '🌾', price: 25, biome: 'outback', r: 0.4 },
  rock: { name: '岩石', icon: '🪨', price: 80, biome: 'any', r: 0.9 },
  cherry: { name: '樱花树', icon: '', price: 220, biome: 'deco', r: 1.4 },
  maple: { name: '红枫', icon: '', price: 220, biome: 'deco', r: 1.4 },
  lotus: { name: '荷花', icon: '', price: 90, biome: 'wetland', r: 0.9, water: true },
  bush: { name: '灌木', icon: '🌳', price: 40, biome: 'any', r: 0.6 },
  flowers: { name: '花坛', icon: '🌷', price: 60, biome: 'deco', r: 0.5 },
};

// 建筑：place：'path' 紧邻道路；'hab' 栖息地内部
export const BUILDINGS = {
  burger: { name: '汉堡店', icon: '🍔', price: 1800, upkeep: 25, place: 'path', sells: 'food', itemPrice: 8, cat: 'shop', desc: '出售汉堡，解决游客饥饿。' },
  drinks: { name: '饮品店', icon: '🥤', price: 1500, upkeep: 20, place: 'path', sells: 'drink', itemPrice: 4, cat: 'shop', desc: '出售冷饮，解决游客口渴。' },
  icecream: { name: '冰淇淋车', icon: '🍦', price: 1200, upkeep: 15, place: 'path', sells: 'treat', itemPrice: 5, cat: 'shop', desc: '甜蜜的冰淇淋，同时缓解饥饿和口渴。' },
  gift: { name: '纪念品店', icon: '🎁', price: 2500, upkeep: 30, place: 'path', sells: 'gift', itemPrice: 15, cat: 'shop', desc: '游客离园前喜欢来买纪念品。' },
  restroom: { name: '洗手间', icon: '🚻', price: 2000, upkeep: 20, place: 'path', sells: 'toilet', itemPrice: 0, cat: 'shop', desc: '游客的基本需求。' },
  bench: { name: '长椅', icon: '🪑', price: 150, upkeep: 0, place: 'path', cat: 'deco', desc: '让疲惫的游客坐下歇脚。' },
  bin: { name: '垃圾桶', icon: '🗑️', price: 80, upkeep: 0, place: 'path', cat: 'deco', desc: '附近的游客会把垃圾扔进桶里。' },
  lamp: { name: '路灯', icon: '💡', price: 120, upkeep: 2, place: 'path', cat: 'deco', desc: '夜晚点亮园区，提升氛围。' },
  edu: { name: '科普展牌', icon: '📋', price: 300, upkeep: 0, place: 'path', cat: 'deco', desc: '放在栖息地旁，游客观赏时获得知识，每天产出保育点数。' },
  fountain: { name: '喷泉', icon: '⛲', price: 900, upkeep: 5, place: 'path', cat: 'deco', desc: '漂亮的喷泉，让附近游客心情愉悦。' },
  photospot: { name: '爱心花框', icon: '', price: 600, upkeep: 0, place: 'path', cat: 'deco', desc: '游客最爱的合影点，路过的人心情都会变好。' },
  lantern: { name: '灯笼串', icon: '', price: 260, upkeep: 2, place: 'path', cat: 'deco', desc: '入夜后亮起的红灯笼，附近的游客会放慢脚步。' },
  clinic: { name: '动物诊所', icon: '', price: 3200, upkeep: 45, place: 'path', cat: 'shop', desc: '有了它才能雇佣兽医，并为动物做基因检测。' },
  feeder: { name: '食槽', icon: '🥩', price: 300, upkeep: 5, place: 'hab', cat: 'animal', desc: '饲养员会定期补充食物。' },
  trough: { name: '饮水槽', icon: '💧', price: 250, upkeep: 2, place: 'hab', cat: 'animal', desc: '没有水域时，动物需要饮水槽。' },
  shelter: { name: '动物小屋', icon: '🛖', price: 900, upkeep: 5, place: 'hab', cat: 'animal', desc: '动物休息与睡觉的庇护所。' },
  statue: { name: '创始人雕像', icon: '', price: 0, upkeep: 0, place: 'path', cat: 'story', desc: '沈秋禾，野趣动物园创始人。' },
  ruin: { name: '废墟', icon: '', price: 0, upkeep: 0, place: 'any', cat: 'story', desc: '荒废多年的旧设施，清理后可以重新利用这块地。' },
  toy: { name: '丰容玩具球', icon: '⚽', price: 200, upkeep: 0, place: 'hab', cat: 'animal', desc: '增加动物的乐趣与丰容。' },
  mud: { name: '泥浴池', icon: '', price: 320, upkeep: 2, place: 'hab', cat: 'animal', desc: '象、犀牛、河马的最爱，能防晒驱虫。' },
  slide: { name: '冰滑梯', icon: '', price: 420, upkeep: 4, place: 'hab', cat: 'animal', desc: '企鹅会排队来滑，北极熊假装不感兴趣。' },
  log: { name: '攀爬木架', icon: '🪵', price: 350, upkeep: 0, place: 'hab', cat: 'animal', desc: '供动物攀爬、磨爪和玩耍。' },
};

export const STAFF = {
  keeper: { name: '饲养员', icon: '🧑‍🌾', hire: 500, salary: 80, desc: '补充食槽和饮水槽，清理栖息地粪便。' },
  janitor: { name: '清洁工', icon: '🧹', hire: 300, salary: 50, desc: '清扫道路上的垃圾。' },
  vet: { name: '兽医', icon: '', hire: 1200, salary: 140, desc: '巡诊并治疗生病的动物。需要先建造动物诊所。', need: 'clinic' },
  guide: { name: '讲解员', icon: '', hire: 600, salary: 70, desc: '在栖息地旁讲解，游客更开心，每天带来保育点数。' },
};

export const PRICES = {
  path: 25,
  fenceEdge: 30,
  habitatBase: 300,
};

export const ANIMAL_NAMES = ['豆豆', '团团', '圆圆', '乐乐', '阿福', '星星', '可可', '奇奇', '雪球', '花花', '闪电', '大壮', '咪咪', '布丁', '糖糖', '球球', '嘟嘟', '小美', '阿宝', '贝贝', '晶晶', '欢欢', '妮妮', '旺财', '小虎', '多多', '果果', '米粒', '豆包', '饺子', '汤圆', '麻薯', '芝麻', '花卷', '馒头', '奶茶', '可乐', '雪碧', '咖啡', '拿铁', '泡芙', '曲奇', '小满', '春分', '谷雨', '霜降', '大雪', '立夏', '小暑', '白露'];
export const SURNAMES = '王李张刘陈杨黄赵吴周徐孙马朱胡郭何高林罗郑梁谢宋唐许韩冯邓曹彭曾肖田董袁潘于蒋蔡余杜叶程苏魏吕丁任沈姚卢姜崔钟谭陆汪范金石廖贾夏韦付方白邹孟熊秦邱江尹薛闫段雷侯龙史陶黎贺顾毛郝龚邵万钱严覃武戴莫孔向汤';
export const GIVEN = ['伟', '芳', '娜', '敏', '静', '丽', '强', '磊', '军', '洋', '勇', '艳', '杰', '娟', '涛', '明', '超', '秀英', '霞', '平', '刚', '桂英', '子轩', '梓涵', '一诺', '欣怡', '浩然', '雨桐', '宇轩', '思远', '佳怡', '诗涵', '晨曦', '若曦', '天佑', '可馨'];

// ---------- 性格 ----------
export const TRAITS = {
  clingy: { name: '黏人', desc: '会主动靠近你，羁绊增长更快。' },
  shy: { name: '胆小', desc: '需要更多耐心，但一旦信任你就不会忘记。' },
  glutton: { name: '贪吃', desc: '饿得更快，喂食时格外高兴。' },
  lazy: { name: '懒洋洋', desc: '一天里大部分时间都在躺着。' },
  curious: { name: '好奇', desc: '喜欢凑到围栏边看游客，更受欢迎。' },
  show: { name: '爱表演', desc: '经常鸣叫、奔跑、摆姿势，适合拍照。' },
};
export const TRAIT_KEYS = Object.keys(TRAITS);

// ---------- 毛色基因：均为隐性，纯合时显现 ----------
export const GENES = {
  white: { name: '白化', short: '白', p: 0.085, color: '#f3efe6' },
  dark: { name: '黑化', short: '墨', p: 0.065, color: '#3a3636' },
  gold: { name: '金色', short: '金', p: 0.045, color: '#e0a23c' },
};
export const GENE_KEYS = Object.keys(GENES);

// ---------- 季节与天气 ----------
export const SEASONS = [{ k: 'spring', name: '春' }, { k: 'summer', name: '夏' }, { k: 'autumn', name: '秋' }, { k: 'winter', name: '冬' }];
export const SEASON_DAYS = 6;
export const WEATHERS = {
  sunny: { name: '晴', cloud: 0.25, guest: 1.0 }, cloudy: { name: '多云', cloud: 0.55, guest: 0.95 }, rain: { name: '小雨', cloud: 0.88, rain: 0.45, guest: 0.6 },
  storm: { name: '雷雨', cloud: 1.0, rain: 1.0, guest: 0.3 }, snow: { name: '雪', cloud: 0.8, snow: 0.7, guest: 0.75 }, fog: { name: '晨雾', cloud: 0.5, fog: 0.62, guest: 0.8 },
};

// ---------- 疾病：症状 → 检查 → 治疗 ----------
export const ILLS = {
  cold: { name: '感冒', sym: ['一直打喷嚏', '鼻头干燥', '不愿离开小屋'], clue: { temp: '体温偏高 0.8℃', listen: '呼吸有轻微杂音', blood: '白细胞略高', look: '鼻腔有清亮分泌物' }, cure: 'warm' },
  belly: { name: '肠胃炎', sym: ['食欲不振', '频繁弓背', '粪便稀软'], clue: { temp: '体温正常', listen: '肠鸣音亢进', blood: '轻度脱水', look: '腹部有些胀' }, cure: 'diet' },
  wound: { name: '脚掌外伤', sym: ['走路一瘸一拐', '反复舔一只脚', '不愿奔跑'], clue: { temp: '体温正常', listen: '心肺正常', blood: '指标正常', look: '脚掌里扎着一根木刺' }, cure: 'clean' },
  parasite: { name: '寄生虫', sym: ['不停蹭树干', '毛发暗淡', '吃得多却变瘦'], clue: { temp: '体温正常', listen: '心肺正常', blood: '嗜酸性粒细胞升高', look: '毛根处有小黑点' }, cure: 'bath' },
  lonely: { name: '情绪低落', sym: ['长时间发呆', '对食物没兴趣', '总望着同一个方向'], clue: { temp: '体温正常', listen: '心肺正常', blood: '指标正常', look: '身体没有任何异常' }, cure: 'company' },
};
export const EXAMS = { temp: '量体温', listen: '听诊', blood: '验血', look: '仔细触诊' };
export const CURES = { warm: '保暖 + 退烧药', diet: '禁食半天 + 益生菌', clean: '清创 + 包扎', bath: '药浴驱虫', company: '陪它坐一会儿' };

// ---------- 图鉴 ----------
export const SHOTS = { any: '初次相遇', eat: '进食', sleep: '睡觉', baby: '幼崽', act: '精彩瞬间' };
export const FACTS = {
  capybara: ['门牙终生都在生长，要靠不断啃草来磨短。', '水豚能在水下憋气将近五分钟。'], deer: ['受惊时会竖起白色尾巴，像举起一面小旗提醒同伴。', '梅花鹿的斑点每只都不同，冬天会变淡。'], zebra: ['斑马的条纹能让叮咬它的苍蝇难以降落。', '群体里的斑马会轮流站岗。'],
  lion: ['雄狮的鬃毛颜色越深，往往越强壮。', '狮子一天能睡二十个小时。'], kangaroo: ['袋鼠的尾巴是它的第五条腿。', '刚出生的袋鼠宝宝只有一颗花生大。'], flamingo: ['粉红色来自它们吃下的藻类和小虾。', '单腿站立几乎不费力气，因为关节会自动锁住。'],
  peacock: ['蓝色并不是色素，而是羽毛结构折射出的光。', '开屏时尾羽会以约每秒 25 次的频率抖动。'], redpanda: ['大尾巴既是围巾，也是平衡杆。', '小熊猫比大熊猫更早被命名为“熊猫”。'], penguin: ['帝企鹅爸爸会把蛋放在脚背上站着孵两个月。', '它们能潜到五百多米深的海里。'],
  hippo: ['河马的“血汗”其实是天然防晒霜。', '它们在水里不游泳，而是在河底奔跑。'], tiger: ['老虎的条纹连皮肤上都有，剃了毛也看得见。', '老虎是少数真正喜欢水的大猫。'], snowleopard: ['雪豹不会吼叫，只会发出像鸟一样的呼哨。', '宽大的脚掌像自带雪鞋。'],
  giraffe: ['长颈鹿的脖子和你一样，只有七块颈椎骨。', '它们每天只需要睡大约半小时。'], polarbear: ['北极熊的皮肤是黑的，毛发是透明的。', '它们能闻到一公里外雪层下的海豹。'], rhino: ['犀牛角的成分和你的指甲一样。', '牛椋鸟会站在它背上帮忙放哨。'],
  elephant: ['象群会为逝去的同伴停留，用鼻子轻轻触碰遗骨。', '它们记得几十年前见过的朋友。'], panda: ['熊猫每天要花十二个小时吃竹子。', '前掌上的“第六指”其实是一块腕骨。'], moondeer: ['没有任何文献记载过它。', '奶奶的日记里写着：它只在园子里的动物都睡得安稳时才会来。'],
};
