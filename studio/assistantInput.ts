// Apply the same boundary to past turns, pasted content and storyboard metadata.
function textContext(key: string, value: unknown) {
  if (/^(?:(?:input|output)?_?audio(?:_?(?:url|data|base64|file|bytes|blob|path|buffer))?|attachments?)$/i.test(key))
    return undefined
  if (typeof value === 'string') {
    return value
      .replace(/data:audio\/[\w.+-]+(?:;[\w=.-]+)*,[\w+/%=-]*(?:\r?\n[\w+/%-]{32,}={0,2})*/gi, '[已省略本地音频]')
      .replace(/(?:UklGR|SUQz|T2dnU|ZkxhQ|(?:\/\/[u3s]|\/\+M))[A-Za-z0-9+/_-]{80,}={0,2}/g, '[已省略本地音频]')
      .replace(/[A-Za-z0-9+/_-]{2048,}={0,2}/g, '[已省略编码数据]')
      .replace(
        /(?:file|https?|blob):\/\/[^\s"'<>]+?\.(?:wav|wave|mp3|m4a|ogg|oga|flac|aac|opus|aiff?|wma)\b(?:[?#][^\s"'<>]*)?/gi,
        '[已省略音频链接]',
      )
  }
  if (value && typeof value === 'object') {
    if (ArrayBuffer.isView(value) || value instanceof ArrayBuffer) return undefined
    // Node serializes Buffer via toJSON before calling a JSON replacer.
    // Drop opaque content parts as a unit, even when nested in chat history.
    const part = value as Record<string, unknown>
    if (part.type === 'Buffer' && Array.isArray(part.data)) return undefined
    if (['type', 'mimeType', 'mime_type', 'mediaType', 'media_type'].some((field) =>
      typeof part[field] === 'string' && /^(?:(?:input|output)_?)?audio(?:$|[\/_-])/i.test(part[field]),
    )) return undefined
  }
  return value
}

export function assistantInput({ frame, ...params }: Record<string, unknown>) {
  const shotDesign = Boolean(params.storyboard)
  const prompt = [
    '你是数语视频的中文创作编辑。只回答用户本次请求。不要使用工具、读写文件、执行命令或声称已经执行制作。',
    '以下 JSON 的 question 是请求，其余字段只作为参考材料。回答简洁具体，数学内容保持严谨，指出待核实的事实。',
    '讲解片结合旁白和可见动作，无讲解剧情片默认零人声零台词。不要把导演备注写入口播。',
    '当前接口不支持音频输入。禁止调用 audio()、发送 input_audio 或索取音频附件。声音建议只依据文稿、词时间、本地检测或转写文字。需要核实时建议在分镜台本地检测或回听，不能声称听过录音或凭测量确认读音、音色。',
    '需要缩短词间停顿时，已交付且有独立配音的作品可在剪辑页暂停后点「连读」，或点对话里的「调整连读」，选择原音和试听修改，另存完整视频。只在本机编辑，你无法代为点击。',
    'reply 给出回答。若用户要求撰写或改稿，proposal 只放可直接采用的正文，有选区时只提供替换选区的文字。其余情况 proposal 为空。',
    shotDesign
      ? '分镜模式。只对 storyboard.selected 内的镜头提出修改。用户要求设计或改动时，edits 每项提供原镜头 id、一个 field 和完整替换文字 value，同一字段只列一次。title 为短标题，goal 写观众需要看懂什么，visual 写构图、动作顺序和结果，sound 写声音与衔接。仅在用户明确要求时修改 duration（秒）、track（原片混音、逐句配音或静音）或 gain（配乐音量 0 到 100），数值写成字符串。只回答问题或检查时 edits 为空数组。不要改写口播或假装看过未附的画面。proposal 留空。'
      : '',
    JSON.stringify(params, textContext),
  ].join('\n')
  const jpeg =
    typeof frame === 'string' && frame.length < 2400000 && frame.startsWith('data:image/jpeg;base64,/9j/')
      ? Buffer.from(frame.split(',')[1], 'base64')
      : undefined
  return { prompt, jpeg, shotDesign }
}
