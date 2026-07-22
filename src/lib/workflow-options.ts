export const SERIES_OPTIONS = [
  { value: '颜色篇', label: '颜色篇 Colors', default: '绿色 Green', object: '苹果', character: '松鼠' },
  { value: '形状篇', label: '形状篇 Shapes', default: '圆形 Circle', object: '皮球', character: '小熊' },
  { value: '数字篇', label: '数字篇 Numbers', default: '数字一 One', object: '气球', character: '小鸟' },
  { value: '字母篇', label: '字母篇 ABC', default: '字母A A', object: '苹果', character: '蚂蚁' },
  { value: '反义词篇', label: '反义词 Opposites', default: '大与小 Big & Small', object: '大象', character: '蚂蚁' },
  { value: '动物篇', label: '动物篇 Animals', default: '小猫 Cat', object: '猫', character: '蝴蝶' },
  { value: '海洋动物篇', label: '海洋动物 Sea Animals', default: '小丑鱼 Fish', object: '小丑鱼', character: '海龟' },
  { value: '昆虫篇', label: '昆虫篇 Insects', default: '蝴蝶 Butterfly', object: '花朵', character: '蝴蝶' },
  { value: '鸟类篇', label: '鸟类 Birds', default: '小鸟 Bird', object: '鸟巢', character: '小鸟' },
  { value: '恐龙篇', label: '恐龙篇 Dinosaurs', default: '霸王龙 T-Rex', object: '火山', character: '霸王龙' },
  { value: '水果篇', label: '水果篇 Fruits', default: '香蕉 Banana', object: '香蕉', character: '猴子' },
  { value: '蔬菜篇', label: '蔬菜篇 Vegetables', default: '胡萝卜 Carrot', object: '胡萝卜', character: '兔子' },
  { value: '食物篇', label: '食物篇 Food', default: '蛋糕 Cake', object: '蛋糕', character: '小熊' },
  { value: '饮品篇', label: '饮品 Drinks', default: '牛奶 Milk', object: '牛奶', character: '小牛' },
  { value: '交通工具篇', label: '交通工具 Vehicles', default: '小汽车 Car', object: '汽车', character: '兔子' },
  { value: '身体部位篇', label: '身体部位 Body', default: '眼睛 Eyes', object: '脸蛋', character: '小女孩' },
  { value: '衣服篇', label: '衣服 Clothes', default: 'T恤 T-shirt', object: 'T恤', character: '小熊' },
  { value: '家具篇', label: '家具家具 Home', default: '椅子 Chair', object: '椅子', character: '小猫' },
  { value: '玩具篇', label: '玩具篇 Toys', default: '积木 Blocks', object: '积木', character: '小男孩' },
  { value: '天气篇', label: '天气篇 Weather', default: '晴天 Sunny', object: '太阳', character: '小兔子' },
  { value: '季节篇', label: '季节篇 Seasons', default: '春天 Spring', object: '花朵', character: '蝴蝶' },
  { value: '植物篇', label: '植物篇 Plants', default: '向日葵 Sunflower', object: '向日葵', character: '小蜜蜂' },
  { value: '太空篇', label: '太空 Space', default: '月亮 Moon', object: '火箭', character: '宇航员' },
  { value: '职业篇', label: '职业 Jobs', default: '医生 Doctor', object: '听诊器', character: '医生' },
  { value: '运动篇', label: '运动 Sports', default: '足球 Soccer', object: '足球', character: '小男孩' },
  { value: '乐器篇', label: '乐器 Musical', default: '钢琴 Piano', object: '钢琴', character: '小女孩' },
  { value: '节日篇', label: '节日 Festivals', default: '圣诞节 Christmas', object: '圣诞树', character: '雪人' },
] as const;

export const AGE_OPTIONS = [
  { value: '3-6岁', label: '3-6岁 幼儿启蒙' },
  { value: '6-9岁', label: '6-9岁 小学低段' },
  { value: '9-12岁', label: '9-12岁 小学高段' },
  { value: '12-15岁', label: '12-15岁 初中阶段' },
] as const;

export const STYLE_OPTIONS = [
  { value: 'children_watercolor', label: '儿童绘本水彩', description: '柔和水彩质感，马卡龙色调' },
  { value: 'cute_3d', label: '可爱3D卡通', description: '圆润Q萌，皮克斯风格' },
  { value: 'flat_illustration', label: '扁平插画', description: '简约干净，现代扁平风' },
  { value: 'anime_manga', label: '日系动漫', description: '清新唯美，动漫风格' },
  { value: 'realistic_photo', label: '写实摄影风', description: '真实质感，高清照片' },
  { value: 'chinese_painting', label: '中国风水墨', description: '水墨韵味，国风意境' },
] as const;

export const WORKFLOW_LIMITS = {
  maxCount: 6,
  topicMaxLength: 20,
  objectMaxLength: 8,
  characterMaxLength: 8,
} as const;

export const CHARACTER_HINT =
  '可选：人物（小女孩/宇航员/公主）、动物（小猫/恐龙/兔子）、物品（机器人/精灵/魔法书）、植物（向日葵/精灵树/蘑菇）';
