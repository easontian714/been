// Fictional trips relative to today so the calendar always opens on a populated month.
export function sampleTrips(places, now=new Date()) {
  const names=new Map(places.map(p=>[p.code,p.name]));
  const rows=[
    [-850, 9,'NZ','皇后镇、瓦纳卡','沿湖骑行，看南阿尔卑斯山的日落'],
    [-790, 6,'AU','墨尔本、吉朗','沿大洋路自驾'],
    [-726, 7,'MX','墨西哥城、普埃布拉','周末逛古董集市'],
    [-682, 6,'US','西雅图、波特兰','咖啡馆和独立书店'],
    [-616, 8,'CA','温哥华、班夫','在落基山徒步'],
    [-554, 5,'ZA','开普敦','去海边看企鹅'],
    [-512, 9,'BR','里约热内卢、圣保罗','周日去海边骑车'],
    [-478, 6,'AR','布宜诺斯艾利斯','圣特尔莫的露天舞会'],
    [-420, 5,'JP','札幌、小樽','在运河边拍夜景'],
    [-389, 4,'FR','巴黎','在塞纳河边看旧书摊'],
    [-349, 6,'IT','博洛尼亚、帕尔马','学做手工意面'],
    [-315, 4,'ES','塞维利亚','老城散步，晚上听弗拉门戈'],
    [-291, 5,'TR','伊斯坦布尔','坐渡轮去亚洲区吃早餐'],
    [-267, 7,'MA','马拉喀什、菲斯','逛老城和染坊'],
    [-215, 8,'TH','清迈、曼谷','周末夜市和泰菜课'],
    [-190, 5,'VN','岘港、会安','沿海骑行，傍晚看灯笼'],
    [-153, 4,'KR','釜山','坐海岸列车'],
    [-140, 7,'JP','金泽、富山','去近江町市场吃海鲜'],
    [-108, 5,'DE','慕尼黑、富森','沿阿尔卑斯山北麓坐火车'],
    [-104, 3,'AT','萨尔茨堡','从德国坐火车过来，听一场音乐会'],
    [-76, 4,'DK','哥本哈根','沿港口骑行'],
    [-48, 3,'IE','都柏林','走一段海岸步道'],
    [-31, 4,'FR','里昂、安纳西','周末去湖边野餐'],
    [-13, 3,'NL','鹿特丹、代尔夫特','建筑漫步，参观陶瓷工坊'],
    [-2, 5,'PT','里斯本、辛特拉','坐电车去贝伦吃蛋挞'],
    [10, 4,'CZ','布拉格','清晨去查理大桥拍照'],
    [24, 7,'IS','雷克雅未克、维克','租车走南岸，给天气留一天机动时间'],
    [56, 6,'NO','卑尔根、弗洛姆','坐峡湾列车，提前订靠窗座位'],
    [99, 8,'PE','库斯科、利马','抵达后先休息两天适应海拔']
  ];
  const day=n=>new Date(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()+n)).toISOString().slice(0,10);
  const marks=new Map([['GB','visited'],['KE','wish'],['FI','wish'],['IN','wish'],['CL','wish']]);
  const plans=rows.map(([offset,length,code,cities,note],i)=>{
    marks.set(code,offset<=0 ? 'visited' : 'wish');
    return {id:'sample-'+i,country:names.get(code),cities:cities.split('、'),note,
      start_date:day(offset),end_date:day(offset+length-1),month_only:false};
  });
  const footprints=Array.from(marks,([code,status])=>({code,status,visits:[]}));
  return {footprints,plans,imported:[],prior:[{code:'GB',is_home:true}]};
}
