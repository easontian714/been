// Short tourist visits with an ordinary PRC passport. Missing entries are unknown.
// Keys in one rule represent alternatives. The zone key is distinct from third-country waivers.
const entryGuide = (() => {
  const rules = new Map();
  function add(codes, keys, note, source, until) {
    for (const code of codes.split(' ')) {
      if (!rules.has(code)) rules.set(code, []);
      rules.get(code).push({ keys: keys.split(' '), note, source, until });
    }
  }

  add('AL AE AZ AG BB BS BY BA DM FJ GD GE KZ QA MV MY MU SR SB TH TO UZ SG AM WS', 'cn', '两国对普通护照有短期互免安排。停留天数、累计期限及行前登记要求因目的地而异。',
    'https://cs.mfa.gov.cn/zggmcgx/cgqzapecswlxk/ylb/202607/t20260716_11984014.html');
  add('RS', 'cn', '持普通护照短期旅游每次最多 30 天。',
    'https://cs.mfa.gov.cn/zggmcg/ljmdd/oz_652287/sewy_654521/rjjl_654531/');
  add('SC', 'cn', '最多 30 天。需提前申请电子入境许可，准备往返机票和酒店订单。',
    'https://cs.mfa.gov.cn/zggmcg/ljmdd/fz_648564/sse_651419/rjjl_651429/');
  add('SM', 'cn', '当地免签最多 90 天。须经意大利前往，另需满足申根入境条件。',
    'https://cs.mfa.gov.cn/zggmcg/ljmdd/oz_652287/smln_654645/rjjl_654655/');
  add('TR', 'cn', '旅游或过境，任意 180 天内累计最多 90 天。',
    'https://tr.china-embassy.gov.cn/sgxw/202601/t20260112_11811289.htm');
  add('MA', 'cn', '短期停留最多 90 天。',
    'https://cs.mfa.gov.cn/zggmcg/ljmdd/fz_648564/mlg_650861/rjjl_650871/');
  add('TN', 'cn', '需出示酒店已收款的住宿凭证及往返机票，民宿订单可能不获接受。',
    'https://cs.mfa.gov.cn/zggmcg/ljmdd/fz_648564/tns_651853/rjjl_651863/');
  add('OM', 'cn', '最多 14 天。需回程票、住宿确认、医保和足够旅费。',
    'https://www.fm.gov.om/en/visitors/entry-visas/');
  add('AO', 'cn', '短期旅游单次最多 30 天，每年累计最多 90 天。',
    'https://cs.mfa.gov.cn/zggmcg/ljmdd/fz_648564/agl_648752/');
  add('BJ', 'cn', '每 90 天内最多停留 30 天。',
    'https://cs.mfa.gov.cn/zggmcg/ljmdd/fz_648564/bn_648814/');
  add('MZ', 'cn', '短期旅游一般最多 30 天。请核对入境登记、手续费、住宿和返程要求。',
    'https://cs.mfa.gov.cn/zggmcg/ljmdd/fz_648564/msbk_650923/rjjl_650933/');
  add('IR', 'cn', '旅游最多 21 天。护照须有至少 6 个月有效期，请核实旅行记录限制及安全提醒。',
    'https://cs.mfa.gov.cn/zggmcg/ljmdd/yz_645708/yl_648190/');
  add('CU', 'cn', '普通护照短期访问最多 90 天，另查入境申报要求。',
    'https://cs.mfa.gov.cn/zggmcg/ljmdd/bmz_655327/gb_656197/');
  add('JM', 'cn', '旅游最多 30 天，须有离境票、酒店订单及足够旅费。',
    'https://cs.mfa.gov.cn/zggmcg/ljmdd/bmz_655327/ymj_657703/rjjl_657713/');
  add('CK', 'cn', '旅游最多 31 天，另查中转国规定。',
    'https://cs.mfa.gov.cn/zggmcg/ljmdd/dyz_658636/kkqd_659196/rjjl_659206/');
  add('RU', 'cn', '限政策允许的短期访问，核对当次停留上限及登记要求。',
    'https://ru.china-embassy.gov.cn/lsfw/zytz_142816/202607/t20260721_11989093.htm', '2027-12-31');
  add('BR', 'cn', '本轮短期免签累计最多 30 天，不可延期。',
    'https://br.china-embassy.gov.cn/lsfw/lqfw10/202605/t20260510_11907939.htm', '2026-12-31');
  add('PH', 'cn', '限从马尼拉尼诺伊·阿基诺或麦克坦－宿务国际机场入境，旅游最多 14 天，须办理 eTravel。',
    'https://ph.china-embassy.gov.cn/lsfw/202601/t20260122_11843596.htm', '2027-01-15');
  add('AT BE BG CH CZ DE DK EE ES FI FR GR HR HU IS IT LI LT LU LV MT NL NO PL PT RO SE SI SK', 'zone', '持有效且覆盖目的地的申根签证，检查剩余入境次数和签注天数。短期停留通常按整个申根区每 180 天累计最多 90 天计算，海外领地另查。',
    'https://home-affairs.ec.europa.eu/policies/schengen/schengen-area_en');
  for (const [code, name] of [['GL', '格陵兰'], ['FO', '法罗群岛']]) {
    add(code, 'required', '普通申根签、英签和美签都不能直接使用。请看签证贴纸，若未注明对' + name + '有效，需提前向丹麦申请。持符合条件的欧盟或申根国家居留许可可免签。',
      'https://nyidanmark.dk/en-GB/You-want-to-apply/Short-stay-visa/Visa-to-the-Faroe-Island-or-Greenland');
  }
  add('CA', 'required', '持中国普通护照赴加拿大旅游，通常需提前办理加拿大访客签证。仅有美签不能免办。',
    'https://www.canada.ca/en/immigration-refugees-citizenship/services/visit-canada/entry-requirements-country.html');
  add('JP', 'jp', '确认签证仍在有效期内、允许旅游且还有入境次数。已使用的单次签证不能再次入境。',
    'https://www.mofa.go.jp/j_info/visit/visa/procedure/validity.html');
  add('KR', 'kr', '确认签证适用于本次旅行，核对有效期、剩余入境次数和获准停留天数。',
    'https://overseas.mofa.go.kr/cn-zh/wpge/m_1199/contents.do');
  add('GG JE IM', 'uk', '持允许对应访问的有效英签，直达或经英国等共同旅行区内相关地点前往。核实许可范围、行程和回程要求。',
    'https://www.gov.uk/guidance/travelling-between-the-uk-and-ireland-isle-of-man-guernsey-or-jersey');
  add('IE', 'uk', '仅限符合短期豁免计划的英国短期签证，且本次须已凭该签证合法入境英国。最多 90 天且不超过本次英国许可的剩余期限。英国工签或长期居留本身不适用。',
    'https://www.irishimmigration.ie/coming-to-visit-ireland/short-stay-visa-waiver-programme/');
  add('CY', 'sch', '须持有效的两次或多次入境申根 C 签，并核对可用天数。塞浦路斯另有入境规定。',
    'https://www.gov.cy/media/sites/145/2025/12/Information-on-visas.pdf#page=2');
  add('RS', 'sch uk us', '凭符合要求的有效签证，半年内可累计停留最多 90 天，须在签证有效期内。',
    'https://cs.mfa.gov.cn/zggmcg/ljmdd/oz_652287/sewy_654521/rjjl_654531/');
  add('MD', 'sch uk us', '持有效非过境签证，每 180 天内累计最多 90 天。',
    'https://cs.mfa.gov.cn/zggmcg/ljmdd/oz_652287/medw_654149/rjjl_654159/');
  add('MX', 'sch uk us jp', '须持有效多次入境签证，限旅游等非受雇访问。电子签证或居留身份请另向使馆核实。',
    'https://embamex.sre.gob.mx/china/index.php/es/visas2');
  add('PE', 'sch uk us', '适用于旅游或商务，入境时所持签证须至少还有 6 个月有效期。',
    'https://www.consulado.pe/es/shanghai/Paginas/Chino.aspx');
  add('CO', 'sch us', '入境时所持签证的剩余有效期须超过 180 天。',
    'https://www.cancilleria.gov.co/sites/default/files/atencion-ciudadano/2026-03/paises-que-requieren-visa-y-que-exigen-visa-12-de-agosto-de-2024.pdf#page=3');
  add('DO', 'sch uk us', '旅游须持有效多次入境签证，申根签需核对签发国是否属于欧盟。',
    'https://consultas.mirex.gob.do/servicios/visas/consulta-de-requisitos-para-extranjeros-ingresar-a-la-republica-dominicana/results?condicion=Extranjeros&country=42&tipoPasaporte=Ordinario&tipoVisa=visa_ts');
  add('PA', 'sch uk us jp kr', '持日本、韩国、英国、美国或欧盟成员国签发的有效签证可申请免签入境。非欧盟国家签发的申根签不一定适用。',
    'https://www.migracion.gob.pa/wp-content/uploads/2026/09/Nacionales-que-requieren-Visa-de-Acuerdo-a-Pasaporte-ordinario.pdf#page=7');
  add('GE', 'jp kr', '另可凭入境当天有效的日本或韩国签证入境，须出示证明。此途径每 180 天内最多停留 90 天。',
    'https://france.mfa.gov.ge/fr/pays-pouvant-entrer-en-georgie-sans-visa-dans-des-conditions-appropriees');
  add('AW BQ CW SX', 'sch uk us', '须持有效多次入境签证。此处指荷属加勒比地区，含荷属圣马丁。',
    'https://www.netherlandsworldwide.nl/caribbean-visa/visa-needed-caribbean');
  add('AR', 'us', '适用美签包括 B1/B2、B1、B2、J、O、P1–P3、E、H-1B。旅游或商务最多 30 天。',
    'https://cshan.cancilleria.gob.ar/en/visa-exemption-chinese-citizens-eta-ave-enter-argentine-republic');
  add('CL', 'us', '须有至少 6 个月有效期，过境类美签不适用。',
    'https://www.consulado.gob.cl/consulados/site/docs/20190220/20190220161313/cuadro_de_visas_corregido060326.pdf#page=5');
  add('CR', 'us', '须持有效多次入境美签，C1、C2、C3 过境签不适用。',
    'https://cs.mfa.gov.cn/zggmcg/ljmdd/bmz_655327/gsdlj_656011/rjjl_656021/');

  add('GI', 'sch', '直布罗陀承认有效申根短期签证，按申根短停规定核对次数和天数。英国签证或英国居留本身不再提供这项豁免。',
    'https://www.gibraltar.gov.gi/press-releases/technical-notice-reminder-concerning-visa-arrangements-5582026-12201');
  add('PF RE GP MQ GF YT MF BL PM NC WF', 'sch', '特殊条件：通常的申根短签不适用。中国护照持有人如有法国领事机构签发的多次签证（有效期 6 个月至 5 年），可能获豁免。须向法方按具体领地和签证核实。',
    'https://www.france-visas.gouv.fr/en/web/france-visas/visa-de-court-sejour');

  return (code, day) => (rules.get(code) || []).filter(rule => !rule.until || day <= rule.until);
})();
