"""Draw original medical icons and three task adapters for the shared harness.
Standard library only. Run in place to regenerate the SVGs used by web and PPT.
The illustrations depict software roles; they contain no patient records.
"""
from pathlib import Path
from html import escape
OUT=Path(__file__).parent
INK='#243343';MUTED='#617184';LINE='#aab9c7';BLUE='#2876b9';GREEN='#2d8537'

def text(x,y,s,size=21,fill=INK,bold=False,anchor='start'):
 return f'<text x="{x}" y="{y}" font-size="{size}" fill="{fill}" font-weight="{600 if bold else 400}" text-anchor="{anchor}">{escape(s)}</text>'
def rect(x,y,w,h,fill='#ffffff',stroke=LINE,rx=12):
 return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}" stroke="{stroke}" stroke-width="1.5"/>'
def arrow(path,color=BLUE,dashed=False):
 return f'<path d="{path}" fill="none" stroke="{color}" stroke-width="2" marker-end="url(#arrow)"'+(' stroke-dasharray="5 5"' if dashed else '')+'/>'

def icon(kind,x,y,scale=1):
 # Original, flat, outlined medical illustrations inspired by the supplied layout.
 hair='#48515a';skin='#f2d6b3';stroke='#43525e'
 if kind in ['doctor','patient']:
  coat='#f7fafb' if kind=='doctor' else '#8ab8d5'
  body=f'<path d="M16 99V79Q18 64 36 61H60Q78 64 80 79V99Z" fill="{coat}"/>'
  body+='<path d="M38 61L48 76L58 61" fill="#d5e8ee"/>'
  body+=f'<path d="M39 54V64L48 71L57 64V54" fill="{skin}"/>'
  body+=f'<ellipse cx="48" cy="35" rx="23" ry="28" fill="{skin}"/>'
  body+=f'<path d="M25 35V26Q25 5 47 5Q73 5 72 31L67 39L64 25Q48 29 38 18L30 35Z" fill="{hair}"/>'
  body+='<path d="M38 38h2m17 0h2" stroke-width="3"/><path d="M44 50q5 4 10 0" fill="none"/>'
  if kind=='doctor':
   body+='<path d="M35 64L29 78L41 82L36 91M61 64L67 78L55 82L60 91" fill="none"/>'
   body+='<path d="M35 66v13q0 12 10 12q10 0 10-12v-8" fill="none" stroke="#507a91" stroke-width="2.3"/><circle cx="55" cy="69" r="3" fill="#527d94"/>'
   body+='<path d="M64 87h10v9H64Z" fill="#dbeaf2"/><path d="M68 89v5m-2-2h4" stroke="#2876b9"/>'
  else:body+='<path d="M30 78v21M66 78v21M48 77v22" fill="none" stroke="#527d94"/>'
 elif kind=='lab':
  body='<path d="M18 10h20v7h-3v37l14 29q4 13-9 13H14Q1 96 6 83l15-29V17h-3Z" fill="#f2f7fa"/>'
  body+='<path d="M20 63L9 85q-3 7 6 7h24q9 0 6-7L34 63Z" fill="#99c9c0"/><circle cx="24" cy="77" r="3" fill="#e6f4f1"/><circle cx="32" cy="85" r="2" fill="#e6f4f1"/>'
  body+='<path d="M65 19h17v57q0 14-9 14q-8 0-8-14Z" fill="#f1f5f8"/><path d="M65 52h17v24q0 14-9 14q-8 0-8-14Z" fill="#e6b5b2"/><rect x="62" y="12" width="23" height="9" rx="2" fill="#87a8c0"/>'
 elif kind=='database':
  body='<path d="M12 25v53c0 21 72 21 72 0V25" fill="#dcebf6"/><ellipse cx="48" cy="25" rx="36" ry="13" fill="#f2f7fb"/><path d="M12 44c0 19 72 19 72 0M12 62c0 19 72 19 72 0" fill="none"/>'
 elif kind=='monitor':
  body='<rect x="7" y="13" width="82" height="62" rx="6" fill="#edf5f5"/><path d="M14 48h16l8-21l14 36l9-21h21" fill="none" stroke="#528f87" stroke-width="3"/><path d="M40 75v14H25v7h47v-7H56V75" fill="#d4e0e8"/>'
 elif kind=='book':
  body='<path d="M9 17q20-9 39 2q20-11 39-2v70q-20-9-39 2q-19-11-39-2Z" fill="#f2e9cf"/><path d="M48 19v70M18 30l20 1M18 43l20 1M18 56l20 1M58 31l19-1M58 44l19-1M58 57l19-1" fill="none"/>'
 elif kind=='tree':
  body='<path d="M48 26v28M21 54h54M21 54v22M75 54v22" fill="none" stroke="#5d8a7b" stroke-width="3"/><rect x="30" y="8" width="36" height="24" rx="5" fill="#d5e7db"/><rect x="4" y="73" width="34" height="25" rx="5" fill="#e5eee7"/><rect x="58" y="73" width="34" height="25" rx="5" fill="#e5eee7"/>'
 else:
  body='<rect x="16" y="12" width="65" height="84" rx="6" fill="#f6f8fa"/><rect x="34" y="5" width="30" height="14" rx="4" fill="#c7dce9"/><path d="M29 36h38M29 47h38M29 58h25" fill="none"/>'
  body+='<circle cx="67" cy="78" r="20" fill="#daebd8"/><path d="M56 78l7 7l14-17" fill="none" stroke="#498455" stroke-width="3"/>'
 return f'<g transform="translate({x} {y}) scale({scale})" stroke="{stroke}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">{body}</g>'

ROUTES={
 'medenv':dict(name='模拟问诊 · MedEnv',case=['病例资料＋初始主诉','通过问诊与检查逐步取证'],role='医生 Agent',tools=[('patient','LLM 病人模拟器','问病史 / 症状'),('lab','LLM 检查模拟器','申请化验 / 影像'),('report','提交诊断','diagnosis')],source='依据病例返回信息',out=['诊断结论','独立 Judge 评分'],desc='医生 Agent 调用病人和检查模拟器，再提交诊断；任务工具与评分器接入同一运行循环。'),
 'ehrqa':dict(name='临床计算 · EHRQA',case=['患者标识＋计算问题','SOFA / KDIGO / AKI'],role='临床计算 Agent',tools=[('database','查询原始病历','run_sql'),('book','读取带答案样例','get_training_examples'),('report','提交数值答案','submit_answer')],source='只读查询 MIMIC 原始库',out=['数值答案','独立参考答案判分'],desc='Agent 通过只读 SQL 查询原始病历、参考训练样例并提交数值答案；下方可回放 13 道题的真实轨迹。'),
 'icu':dict(name='ICU 早期预警',case=['患者记录＋观察时点 T','仅能查询 T 之前的证据'],role='巡视 Agent',tools=[('monitor','查生命体征 / 化验','get_vitals / get_labs'),('tree','探索患者记录图','get_stay_map / get_records'),('report','提交风险与依据','submit_assessment')],source='专用查询或记录图工具',out=['风险概率＋证据','按独立结局标签评测'],desc='固定观察时点，Agent 查询已发生的记录并提交风险概率；可替换专用查询或记录图工具，复用同一运行框架。')
}

def diagram(key):
 r=ROUTES[key]
 a=['<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="540" viewBox="0 0 1440 540" role="img" aria-labelledby="title desc">',f'<title id="title">MIMIC Universe Harness：{escape(r["name"])}</title>',f'<desc id="desc">{escape(r["desc"])}</desc>',
 '<defs><marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 1L9 5L0 9Z" fill="#617e98"/></marker></defs>',
 '<rect width="1440" height="540" fill="white"/><g font-family="Microsoft YaHei, Noto Sans CJK SC, sans-serif">']
 # Four columns: case, invariant runtime, swappable tools, task-specific evaluation.
 for x,w,title,fill in [(12,246,'任务与病例','#fafbfc'),(300,468,'通用 Agent Harness','#f0f6fb'),(812,288,'按任务替换工具','#f4f8f3'),(1144,284,'输出与独立评测','#fafbfc')]:
  a+=[rect(x,18,w,386,fill),text(x+w/2,58,title,23,bold=True,anchor='middle')]
 a += [icon('patient',91,91,1.02),text(135,242,r['name'],21,bold=True,anchor='middle')]
 for i,line in enumerate(r['case']):a.append(text(135,282+i*33,line,19,anchor='middle'))
 a += [text(135,369,'Task · 目标与输出协议',17,MUTED,anchor='middle'),arrow('M260 210H292')]
 a += [text(534,97,'模型可替换 · Prompt 可配置',18,MUTED,anchor='middle'),icon('doctor',321,155,1.12),text(375,301,r['role'],19,bold=True,anchor='middle')]
 for y,num,title,sub in [(121,'①','组织上下文','Memory · 按需加载资源'),(201,'②','模型决策','选择工具 / 提交答案'),(281,'③','执行与反馈','参数校验 / 结果 / 错误')]:
  a += [rect(462,y,280,62,'#ffffff','#b5cadd',7),text(477,y+26,num+' '+title,21,bold=True),text(477,y+50,sub,17,MUTED)]
 for y in [183,263]:a.append(arrow(f'M602 {y+1}V{y+14}'))
 a += [arrow('M462 372H375V323'),arrow('M742 343V372H465'),text(566,391,'更新记忆，进入下一轮',17,MUTED,anchor='middle'),arrow('M770 210H804'),text(792,191,'调用',15,MUTED,anchor='middle'),arrow('M810 252H776'),text(792,279,'返回',15,MUTED,anchor='middle')]
 for y,(kind,title,sub) in zip([103,194,285],r['tools']):
  a += [icon(kind,830,y,.56),text(900,y+27,title,21,bold=True),text(900,y+57,sub,15.5,MUTED)]
 a += [text(956,385,r['source'],17,MUTED,anchor='middle'),arrow('M1102 210H1136')]
 a += [icon('report',1234,88,.95),text(1286,225,r['out'][0],23,bold=True,anchor='middle'),text(1286,263,r['out'][1],20,anchor='middle'),text(1286,295,'标签保留在评测侧',17,MUTED,anchor='middle'),text(1286,350,'完整轨迹 · 可回放',20,BLUE,bold=True,anchor='middle'),text(1286,381,'输入 / 行动 / 返回 / 结果',16.5,MUTED,anchor='middle')]
 a += [rect(12,431,1416,91,'#f4f6f8','#c5cfd8',10),text(37,465,'共享运行层',22,bold=True),text(205,465,'上下文与证据记忆    ·    工具注册    ·    步数 / 超时 / 重试    ·    全程留痕',21),text(37,502,'扩展一个任务：定义 Task ＋ 接入 Tools / Environment ＋ 配置 Evaluator',22,BLUE,bold=True)]
 a += ['</g></svg>']
 return ''.join(a)

if __name__=='__main__':
 for key in ROUTES:(OUT/f'harness-{key}.svg').write_text(diagram(key))
 for kind in ['doctor','patient','lab','database','monitor','report','tree','book']:
  (OUT/f'icon-{kind}.svg').write_text('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 104">'+icon(kind,0,0)+'</svg>')
 print('Generated three diagrams and eight original vector icons.')
