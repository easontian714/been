-- Owners manage email grants. No viewer access to the source tables.
create table public.been_shares (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  viewer_email text not null check (length(viewer_email) <= 254 and
     viewer_email=lower(trim(viewer_email)) and viewer_email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'),
  display_name text not null check (length(trim(display_name)) between 1 and 36),
  unique (owner_id,viewer_email)
);
create index been_shares_recipient on public.been_shares(viewer_email);
alter table public.been_shares enable row level security;
revoke all on public.been_shares from public,anon,authenticated;
grant select,delete on public.been_shares to authenticated;
grant insert (viewer_email,display_name) on public.been_shares to authenticated;
create policy "Manage my outgoing Been shares" on public.been_shares for all to authenticated
using (owner_id=(select auth.uid()) and (select auth.jwt()->'app_metadata'->>'provider')='google')
with check (owner_id=(select auth.uid()) and (select auth.jwt()->'app_metadata'->>'provider')='google'
  and viewer_email <> lower((select auth.jwt()->>'email')));

-- These helpers are private. Only the authenticated entry point below is exposed.
create schema if not exists been_private;
revoke all on schema been_private from public,anon,authenticated;
create function been_private.incoming(viewer uuid, requested uuid)
returns table (share_id uuid, display_name text, snapshot jsonb)
language sql stable security invoker set search_path = '' as $body$
  with allowed as materialized (
    select s.id, s.owner_id, s.display_name
    from public.been_shares s join auth.users u on lower(u.email)=s.viewer_email
    where u.id=viewer and u.email_confirmed_at is not null and s.owner_id<>viewer
      and exists (select 1 from auth.identities i where i.user_id=viewer and i.provider='google'
        and lower(i.identity_data->>'email')=s.viewer_email and i.identity_data->>'email_verified'='true')
  )
  select a.id,a.display_name,
    case when a.id=requested then (
      with edits as materialized (
        select t.origin_key::jsonb as k from public.been_trips t
        where t.user_id=a.owner_id and t.origin_key is not null
      ),
      -- Mirror Been's country normalization to omit overridden originals, including their notes.
      names as (
        select $aliases${"AW":["阿鲁巴","aruba"],"AF":["阿富汗","afghanistan"],"AO":["安哥拉","angola"],"AI":["安圭拉","anguilla"],"AX":["奥兰","åland islands"],"AL":["阿尔巴尼亚","albania"],"AD":["安道尔","andorra"],"AE":["阿联酋","united arab emirates"],"AR":["阿根廷","argentina"],"AM":["亚美尼亚","armenia"],"AS":["美属萨摩亚","american samoa"],"AQ":["南极洲","antarctica"],"TF":["法属南部领地","french southern and antarctic lands"],"AG":["安提瓜和巴布达","antigua and barbuda"],"AU":["澳大利亚","australia"],"AT":["奥地利","austria"],"AZ":["阿塞拜疆","azerbaijan"],"BI":["布隆迪","burundi"],"BE":["比利时","belgium"],"BJ":["贝宁","benin"],"BF":["布基纳法索","burkina faso"],"BD":["孟加拉国","bangladesh"],"BG":["保加利亚","bulgaria"],"BH":["巴林","bahrain"],"BS":["巴哈马","bahamas"],"BA":["波黑","bosnia and herzegovina"],"BL":["圣巴泰勒米","saint barthélemy"],"SH":["圣赫勒拿、阿森松和特里斯坦-达库尼亚","saint helena, ascension and tristan da cunha"],"BY":["白俄罗斯","belarus"],"BZ":["伯利兹","belize"],"BM":["百慕大","bermuda"],"BO":["玻利维亚","bolivia"],"BQ":["荷兰加勒比区","caribbean netherlands"],"BR":["巴西","brazil"],"BB":["巴巴多斯","barbados"],"BN":["文莱","brunei"],"BT":["不丹","bhutan"],"BV":["布韦岛","bouvet island"],"BW":["博茨瓦纳","botswana"],"CF":["中非","central african republic"],"CA":["加拿大","canada"],"CC":["科科斯（基林）群岛","cocos (keeling) islands"],"CH":["瑞士","switzerland"],"CL":["智利","chile"],"CN":["中国","china"],"CI":["科特迪瓦","ivory coast"],"CM":["喀麦隆","cameroon"],"CD":["刚果（金）","dr congo"],"CG":["刚果（布）","republic of the congo"],"CK":["库克群岛","cook islands"],"CO":["哥伦比亚","colombia"],"KM":["科摩罗","comoros"],"CV":["佛得角","cape verde"],"CR":["哥斯达黎加","costa rica"],"CU":["古巴","cuba"],"CW":["库拉索","curaçao"],"CX":["圣诞岛","christmas island"],"KY":["开曼群岛","cayman islands"],"CY":["塞浦路斯","cyprus","北塞浦路斯","northern cyprus","north cyprus","北塞","南塞浦路斯"],"CZ":["捷克","czechia"],"DE":["德国","germany"],"DJ":["吉布提","djibouti"],"DM":["多米尼克","dominica"],"DK":["丹麦","denmark"],"DO":["多米尼加","dominican republic"],"DZ":["阿尔及利亚","algeria"],"EC":["厄瓜多尔","ecuador"],"EG":["埃及","egypt"],"ER":["厄立特里亚","eritrea"],"EH":["阿拉伯撒哈拉民主共和国","western sahara","西撒哈拉"],"ES":["西班牙","spain"],"EE":["爱沙尼亚","estonia"],"ET":["埃塞俄比亚","ethiopia"],"FI":["芬兰","finland"],"FJ":["斐济","fiji"],"FK":["福克兰群岛","falkland islands"],"FR":["法国","france"],"FO":["法罗群岛","faroe islands"],"FM":["密克罗尼西亚联邦","micronesia"],"GA":["加蓬","gabon"],"GB":["英国","united kingdom"],"GE":["格鲁吉亚","georgia"],"GG":["根西","guernsey"],"GH":["加纳","ghana"],"GI":["直布罗陀","gibraltar"],"GN":["几内亚","guinea"],"GP":["瓜德罗普","guadeloupe"],"GM":["冈比亚","gambia"],"GW":["几内亚比绍","guinea-bissau"],"GQ":["赤道几内亚","equatorial guinea"],"GR":["希腊","greece"],"GD":["格林纳达","grenada"],"GL":["格陵兰","greenland"],"GT":["危地马拉","guatemala"],"GF":["法属圭亚那","french guiana"],"GU":["关岛","guam"],"GY":["圭亚那","guyana"],"HK":["香港","hong kong"],"HM":["赫德岛和麦克唐纳群岛","heard island and mcdonald islands"],"HN":["洪都拉斯","honduras"],"HR":["克罗地亚","croatia"],"HT":["海地","haiti"],"HU":["匈牙利","hungary"],"ID":["印尼","indonesia"],"IM":["马恩岛","isle of man"],"IN":["印度","india"],"IO":["英属印度洋领地","british indian ocean territory"],"IE":["爱尔兰","ireland"],"IR":["伊朗","iran"],"IQ":["伊拉克","iraq"],"IS":["冰岛","iceland"],"IL":["以色列","israel"],"IT":["意大利","italy"],"JM":["牙买加","jamaica"],"JE":["泽西","jersey"],"JO":["约旦","jordan"],"JP":["日本","japan"],"KZ":["哈萨克斯坦","kazakhstan"],"KE":["肯尼亚","kenya"],"KG":["吉尔吉斯斯坦","kyrgyzstan"],"KH":["柬埔寨","cambodia"],"KI":["基里巴斯","kiribati"],"KN":["圣基茨和尼维斯","saint kitts and nevis"],"KR":["韩国","south korea"],"XK":["科索沃","kosovo"],"KW":["科威特","kuwait"],"LA":["老挝","laos"],"LB":["黎巴嫩","lebanon"],"LR":["利比里亚","liberia"],"LY":["利比亚","libya"],"LC":["圣卢西亚","saint lucia"],"LI":["列支敦士登","liechtenstein"],"LK":["斯里兰卡","sri lanka"],"LS":["莱索托","lesotho"],"LT":["立陶宛","lithuania"],"LU":["卢森堡","luxembourg"],"LV":["拉脱维亚","latvia"],"MO":["澳门","macau"],"MF":["法属圣马丁","saint martin"],"MA":["摩洛哥","morocco"],"MC":["摩纳哥","monaco"],"MD":["摩尔多瓦","moldova"],"MG":["马达加斯加","madagascar"],"MV":["马尔代夫","maldives"],"MX":["墨西哥","mexico"],"MH":["马绍尔群岛","marshall islands"],"MK":["北马其顿","north macedonia"],"ML":["马里","mali"],"MT":["马耳他","malta"],"MM":["缅甸","myanmar"],"ME":["黑山","montenegro"],"MN":["蒙古","mongolia"],"MP":["北马里亚纳群岛","northern mariana islands"],"MZ":["莫桑比克","mozambique"],"MR":["毛里塔尼亚","mauritania"],"MS":["蒙特塞拉特","montserrat"],"MQ":["马提尼克","martinique"],"MU":["毛里求斯","mauritius"],"MW":["马拉维","malawi"],"MY":["马来西亚","malaysia"],"YT":["马约特","mayotte"],"NA":["纳米比亚","namibia"],"NC":["新喀里多尼亚","new caledonia"],"NE":["尼日尔","niger"],"NF":["诺福克岛","norfolk island"],"NG":["尼日利亚","nigeria"],"NI":["尼加拉瓜","nicaragua"],"NU":["纽埃","niue"],"NL":["荷兰","netherlands"],"NO":["挪威","norway"],"NP":["尼泊尔","nepal"],"NR":["瑙鲁","nauru"],"NZ":["新西兰","new zealand"],"OM":["阿曼","oman"],"PK":["巴基斯坦","pakistan"],"PA":["巴拿马","panama"],"PN":["皮特凯恩群岛","pitcairn islands"],"PE":["秘鲁","peru"],"PH":["菲律宾","philippines"],"PW":["帕劳","palau"],"PG":["巴布亚新几内亚","papua new guinea"],"PL":["波兰","poland"],"PR":["波多黎各","puerto rico"],"KP":["朝鲜","north korea"],"PT":["葡萄牙","portugal"],"PY":["巴拉圭","paraguay"],"PS":["巴勒斯坦","palestine"],"PF":["法属波利尼西亚","french polynesia"],"QA":["卡塔尔","qatar"],"RE":["留尼汪","réunion"],"RO":["罗马尼亚","romania"],"RU":["俄罗斯","russia"],"RW":["卢旺达","rwanda"],"SA":["沙特阿拉伯","saudi arabia"],"SD":["苏丹","sudan"],"SN":["塞内加尔","senegal"],"SG":["新加坡","singapore"],"GS":["南乔治亚和南桑威奇群岛","south georgia"],"SJ":["斯瓦尔巴和扬马延","svalbard and jan mayen"],"SB":["所罗门群岛","solomon islands"],"SL":["塞拉利昂","sierra leone"],"SV":["萨尔瓦多","el salvador"],"SM":["圣马力诺","san marino"],"SO":["索马里","somalia"],"PM":["圣皮埃尔和密克隆","saint pierre and miquelon"],"RS":["塞尔维亚","serbia"],"SS":["南苏丹","south sudan"],"ST":["圣多美和普林西比","são tomé and príncipe"],"SR":["苏里南","suriname"],"SK":["斯洛伐克","slovakia"],"SI":["斯洛文尼亚","slovenia"],"SE":["瑞典","sweden"],"SZ":["斯威士兰","eswatini"],"SX":["荷属圣马丁","sint maarten"],"SC":["塞舌尔","seychelles"],"SY":["叙利亚","syria"],"TC":["特克斯和凯科斯群岛","turks and caicos islands"],"TD":["乍得","chad"],"TG":["多哥","togo"],"TH":["泰国","thailand"],"TJ":["塔吉克斯坦","tajikistan"],"TK":["托克劳","tokelau"],"TM":["土库曼斯坦","turkmenistan"],"TL":["东帝汶","timor-leste"],"TO":["汤加","tonga"],"TT":["特立尼达和多巴哥","trinidad and tobago"],"TN":["突尼斯","tunisia"],"TR":["土耳其","türkiye"],"TV":["图瓦卢","tuvalu"],"TW":["台湾","taiwan"],"TZ":["坦桑尼亚","tanzania"],"UG":["乌干达","uganda"],"UA":["乌克兰","ukraine"],"UM":["美国本土外小岛屿","united states minor outlying islands"],"UY":["乌拉圭","uruguay"],"US":["美国","united states"],"UZ":["乌兹别克斯坦","uzbekistan"],"VA":["梵蒂冈","vatican city"],"VC":["圣文森特和格林纳丁斯","saint vincent and the grenadines"],"VE":["委内瑞拉","venezuela"],"VG":["英属维尔京群岛","british virgin islands"],"VI":["美属维尔京群岛","united states virgin islands"],"VN":["越南","vietnam"],"VU":["瓦努阿图","vanuatu"],"WF":["瓦利斯和富图纳","wallis and futuna"],"WS":["萨摩亚","samoa"],"YE":["也门","yemen"],"ZA":["南非","south africa"],"ZM":["赞比亚","zambia"],"ZW":["津巴布韦","zimbabwe"],"XS":["索马里兰","somaliland"]}$aliases$::jsonb as aliases
      )
      select jsonb_build_object(
        'footprints',coalesce((
          select jsonb_agg(jsonb_build_object('code',f.code,'status',f.status,'visits',coalesce((
            select jsonb_agg(jsonb_build_object('start',v->>'start','end',v->>'end'))
            from jsonb_array_elements(f.visits) v
            where f.status in ('visited','lived') and coalesce(v->>'start',v->>'end') is not null
              and not exists (select 1 from edits where k->>0=f.code
                and left(k->>1,length(coalesce(v->>'start',v->>'end')))=coalesce(v->>'start',v->>'end')
                and left(k->>2,length(coalesce(v->>'end',v->>'start')))=coalesce(v->>'end',v->>'start')
                and (k->>3='true')=(length(coalesce(v->>'start',v->>'end'))=7))
          ),'[]'::jsonb))) from public.ilr_footprints f where f.user_id=a.owner_id
        ),'[]'::jsonb),
        'plans',coalesce((
          select jsonb_agg(jsonb_build_object('country',t.country,'cities',t.cities,'start_date',t.start_date,
            'end_date',t.end_date,'month_only',t.month_only,'missing_date',t.missing_date,'note',t.note))
          from public.been_trips t where t.user_id=a.owner_id
        ),'[]'::jsonb),
        'imported',coalesce((
          select jsonb_agg(jsonb_build_object('country',t.country,'cities',t.cities,
            'depart_uk_date',t.depart_uk_date,'return_uk_date',t.return_uk_date,'note',t.note))
          from public.ilr_trips t where t.user_id=a.owner_id and not exists (
            select 1 from edits cross join names
            where k->>1=to_char(t.depart_uk_date,'YYYY-MM-DD') and k->>2=to_char(t.return_uk_date,'YYYY-MM-DD')
              and k->>3='false' and (lower(k->>0)=lower(trim(t.country))
                or (aliases->(k->>0)) ? lower(trim(t.country)))
          )
        ),'[]'::jsonb),
        'prior',coalesce((
          select jsonb_agg(jsonb_build_object('code',p.code,'is_home',p.is_home))
          from public.been_prior_places p where p.user_id=a.owner_id
        ),'[]'::jsonb)
      )
    ) end
  from allowed a order by a.display_name,a.id
$body$;
revoke all on function been_private.incoming(uuid,uuid) from public,anon,authenticated;

create function public.been_incoming(requested uuid default null)
returns table (share_id uuid, display_name text, snapshot jsonb)
language sql stable security definer set search_path = '' as $body$
  select * from been_private.incoming(auth.uid(),requested)
  where auth.jwt()->'app_metadata'->>'provider'='google'
$body$;
revoke all on function public.been_incoming(uuid) from public,anon,authenticated;
grant execute on function public.been_incoming(uuid) to authenticated;
