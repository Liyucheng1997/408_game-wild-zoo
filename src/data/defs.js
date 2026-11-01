// 游戏数据：物种、植物、建筑、员工

// terrain：各地形适宜度（0~1）；waterNeed：所需水域占比；swim：会游泳
// space：首只所需格数，spacePer：每多一只所需格数；group：舒适群体规模
// fol：所需同生态植物密度（每格）；star：解锁所需星级；cc：所需保育点数
export const SPECIES = {
  zebra: {
    name: '平原斑马', icon: '🦓', price: 2500, cc: 0, star: 0, diet: 'herb', biome: 'savanna', region: '非洲',
    terrain: { savanna: 1, grass: 0.85, dirt: 0.6, sand: 0.5, snow: 0 }, waterNeed: 0, swim: false,
    space: 14, spacePer: 4, group: [3, 10], fol: 0.08, appeal: 55, walk: 1.3, run: 5.5,
    adult: 5, gest: 3, life: 120, desc: '群居的草原动物，喜欢开阔的稀树草原。每只的条纹都独一无二。',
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
    adult: 5, gest: 3, life: 100, desc: '用强壮的后腿跳跃前进，来自澳大利亚内陆的红土荒原。',
  },
  flamingo: {
    name: '火烈鸟', icon: '🦩', price: 1800, cc: 0, star: 0, diet: 'herb', biome: 'wetland', region: '非洲',
    terrain: { sand: 1, dirt: 0.8, grass: 0.6, savanna: 0.5, snow: 0 }, waterNeed: 0.25, swim: true,
    space: 8, spacePer: 1.5, group: [5, 16], fol: 0.12, appeal: 45, walk: 0.9, run: 2.5,
    adult: 4, gest: 2, life: 90, desc: '粉红色的涉禽，喜欢成群在浅水中觅食，常单腿站立休息。',
  },
  penguin: {
    name: '帝企鹅', icon: '🐧', price: 3500, cc: 0, star: 1, diet: 'carn', biome: 'tundra', region: '南极',
    terrain: { snow: 1, sand: 0.3, dirt: 0.15, grass: 0.1, savanna: 0 }, waterNeed: 0.3, swim: true,
    space: 10, spacePer: 1.5, group: [4, 14], fol: 0.04, appeal: 70, walk: 0.5, run: 1.2,
    adult: 4, gest: 3, life: 90, desc: '世界上最大的企鹅，陆地上摇摇摆摆，水中却是游泳健将。',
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
    adult: 7, gest: 5, life: 130, desc: '地球上最高的动物，用长长的脖子取食树梢的嫩叶。',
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
    adult: 8, gest: 6, life: 160, desc: '陆地上最大的动物，聪明而重感情，需要非常大的空间。',
  },
  panda: {
    name: '大熊猫', icon: '🐼', price: 18000, cc: 100, star: 3, diet: 'herb', biome: 'forest', region: '亚洲',
    terrain: { grass: 1, dirt: 0.8, savanna: 0.3, sand: 0.2, snow: 0.3 }, waterNeed: 0, swim: false,
    space: 16, spacePer: 6, group: [1, 3], fol: 0.25, appeal: 115, walk: 0.7, run: 2.5,
    adult: 7, gest: 5, life: 120, needsBamboo: true, desc: '国宝！几乎只吃竹子，栖息地里一定要种上竹林。',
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
  feeder: { name: '食槽', icon: '🥩', price: 300, upkeep: 5, place: 'hab', cat: 'animal', desc: '饲养员会定期补充食物。' },
  trough: { name: '饮水槽', icon: '💧', price: 250, upkeep: 2, place: 'hab', cat: 'animal', desc: '没有水域时，动物需要饮水槽。' },
  shelter: { name: '动物小屋', icon: '🛖', price: 900, upkeep: 5, place: 'hab', cat: 'animal', desc: '动物休息与睡觉的庇护所。' },
  toy: { name: '丰容玩具球', icon: '⚽', price: 200, upkeep: 0, place: 'hab', cat: 'animal', desc: '增加动物的乐趣与丰容。' },
  log: { name: '攀爬木架', icon: '🪵', price: 350, upkeep: 0, place: 'hab', cat: 'animal', desc: '供动物攀爬、磨爪和玩耍。' },
};

export const STAFF = {
  keeper: { name: '饲养员', icon: '🧑‍🌾', hire: 500, salary: 80, desc: '补充食槽和饮水槽，清理栖息地粪便。' },
  janitor: { name: '清洁工', icon: '🧹', hire: 300, salary: 50, desc: '清扫道路上的垃圾。' },
};

export const PRICES = {
  path: 25,
  fenceEdge: 30,
  habitatBase: 300,
};

export const ANIMAL_NAMES = ['豆豆', '团团', '圆圆', '乐乐', '阿福', '星星', '可可', '奇奇', '雪球', '花花', '闪电', '大壮', '咪咪', '布丁', '糖糖', '球球', '嘟嘟', '小美', '阿宝', '贝贝', '晶晶', '欢欢', '妮妮', '旺财', '小虎', '多多', '果果', '米粒', '豆包', '饺子', '汤圆', '麻薯', '芝麻', '花卷', '馒头', '奶茶', '可乐', '雪碧', '咖啡', '拿铁', '泡芙', '曲奇', '小满', '春分', '谷雨', '霜降', '大雪', '立夏', '小暑', '白露'];
export const SURNAMES = '王李张刘陈杨黄赵吴周徐孙马朱胡郭何高林罗郑梁谢宋唐许韩冯邓曹彭曾肖田董袁潘于蒋蔡余杜叶程苏魏吕丁任沈姚卢姜崔钟谭陆汪范金石廖贾夏韦付方白邹孟熊秦邱江尹薛闫段雷侯龙史陶黎贺顾毛郝龚邵万钱严覃武戴莫孔向汤';
export const GIVEN = ['伟', '芳', '娜', '敏', '静', '丽', '强', '磊', '军', '洋', '勇', '艳', '杰', '娟', '涛', '明', '超', '秀英', '霞', '平', '刚', '桂英', '子轩', '梓涵', '一诺', '欣怡', '浩然', '雨桐', '宇轩', '思远', '佳怡', '诗涵', '晨曦', '若曦', '天佑', '可馨'];
