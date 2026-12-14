/* OpenRouter conversation and reviewed page edits for the Life Atlas. */
(() => {
  const get = id => document.getElementById(id);
  const title = get('goal-title');
  const motivation = get('motivation');
  const slug = document.body.dataset.goal;
  const weekly = slug.startsWith('week-');
  const storageKey = 'life-atlas-chat-' + slug;
  const credentialKey = 'life-atlas-openrouter-session';
  const defaultModel = '~openai/gpt-sol-latest';
  const sectionsNode = get('goal-sections');
  const transcript = get('atlas-transcript');
  const status = get('atlas-chat-status');
  const input = get('atlas-message');
  const send = get('atlas-send');
  const model = get('atlas-model');
  const credential = get('atlas-key');
  let state = {messages:[],sections:[],model:defaultModel};
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved && Array.isArray(saved.messages) && Array.isArray(saved.sections)) {
      state = saved;
    }
    credential.value = sessionStorage.getItem(credentialKey) || '';
  } catch {}
  model.value = state.model || defaultModel;

  function saveChat() {
    try { localStorage.setItem(storageKey, JSON.stringify(state)); }
    catch { status.textContent = 'Browser storage unavailable. Conversation cannot be saved.'; }
  }
  credential.addEventListener('input', () => {
    try {
      if (credential.value.trim()) sessionStorage.setItem(credentialKey, credential.value.trim());
      else sessionStorage.removeItem(credentialKey);
    } catch {}
  });
  model.addEventListener('input', () => {
    state.model = model.value.trim();
    saveChat();
  });


  // Parse generated markup in an inert template and recreate only safe elements.
  const formatTags = new Set(['H1','H2','H3','H4','H5','H6','P','DIV','BR','UL','OL','LI',
    'STRONG','B','EM','I','U','S','BLOCKQUOTE','PRE','CODE','HR','A','TABLE','THEAD','TBODY','TR','TH','TD']);
  const blockedTags = new Set(['SCRIPT','STYLE','IFRAME','OBJECT','EMBED','SVG','MATH','TEMPLATE']);
  const markupPattern = /<\/?(?:h[1-6]|p|div|br|ul|ol|li|strong|b|em|i|u|s|blockquote|pre|code|hr|a|table|thead|tbody|tr|th|td)(?:\s[^<>]*)?\s*\/?>/i;

  function safeMarkup(value) {
    const template = document.createElement('template');
    template.innerHTML = value;
    const result = document.createElement('div');
    function appendSafe(source, destination) {
      for (const node of source.childNodes) {
        if (node.nodeType === 3) {
          destination.append(document.createTextNode(node.textContent));
          continue;
        }
        if (node.nodeType !== 1 || blockedTags.has(node.tagName)) continue;
        if (!formatTags.has(node.tagName)) {
          appendSafe(node, destination);
          continue;
        }
        const safe = document.createElement(node.tagName.toLowerCase());
        if (node.tagName === 'A') {
          const href = node.getAttribute('href') || '';
          if (/^(https?:|mailto:)/i.test(href.trim())) {
            safe.setAttribute('href',href.trim());
            safe.setAttribute('target','_blank');
            safe.setAttribute('rel','noopener noreferrer');
          }
        }
        appendSafe(node,safe);
        destination.append(safe);
      }
    }
    appendSafe(template.content,result);
    return result;
  }

  function renderFormatted(target, value) {
    const text = String(value || '');
    if (markupPattern.test(text)) {
      const safe = safeMarkup(text);
      target.replaceChildren(...safe.childNodes);
      target.classList.add('atlas-formatted');
      return true;
    }
    // A plain-text entry can also use Markdown heading notation.
    if (/^#{1,6}\s+\S/m.test(text)) {
      target.replaceChildren();
      for (const line of text.split(/\r?\n/)) {
        const heading = line.match(/^(#{1,6})\s+(.+)$/);
        const node = document.createElement(heading ? 'h' + heading[1].length : 'div');
        node.textContent = heading ? heading[2] : line || '\u00a0';
        target.append(node);
      }
      target.classList.add('atlas-formatted');
      return true;
    }
    target.textContent = text;
    target.classList.remove('atlas-formatted');
    return false;
  }

  function headingText(value) {
    const text = String(value || '');
    return markupPattern.test(text) ? safeMarkup(text).textContent : text.replace(/^#{1,6}\s+/,'');
  }

  function pastePlainText(event) {
    if (!event.clipboardData) return;
    event.preventDefault();
    const selection = window.getSelection();
    if (!selection || !selection.rangeCount) return;
    const range = selection.getRangeAt(0);
    const text = document.createTextNode(event.clipboardData.getData('text/plain'));
    range.deleteContents();
    range.insertNode(text);
    range.setStartAfter(text);
    range.collapse(true);
    selection.removeAllRanges();
    selection.addRange(range);
    event.currentTarget.dispatchEvent(new Event('input'));
  }

  function editedContent(node, formatted) {
    return formatted ? safeMarkup(node.innerHTML).innerHTML : node.innerText;
  }

  // The motivation field has the same content format as a generated section.
  let motivationFormatted = renderFormatted(motivation, motivation.innerText);
  motivation.contentEditable = motivationFormatted ? 'true' : 'plaintext-only';
  title.textContent = headingText(title.innerText);
  function currentMotivation() {
    return editedContent(motivation, motivationFormatted);
  }
  function persistPage() {
    try {
      localStorage.setItem('life-atlas-page-' + slug,
        JSON.stringify({title:title.innerText,motivation:currentMotivation()}));
    } catch {
      status.textContent = 'Browser storage unavailable. Page edits could not be saved.';
    }
    document.title = title.innerText || 'Life Atlas';
  }
  motivation.addEventListener('input',persistPage);
  motivation.addEventListener('paste',pastePlainText);
  title.addEventListener('input',persistPage);
  motivation.addEventListener('blur', () => {
    if (motivationFormatted) renderFormatted(motivation,currentMotivation());
  });

  function updateWeeklyProgress() {
    if (!weekly) return;
    const complete = state.sections.filter(section => section.done === true).length;
    get('weekly-progress').textContent = complete+' / '+state.sections.length+' complete';
  }

  function renderSections() {
    sectionsNode.replaceChildren();
    for (const section of state.sections) {
      const article = document.createElement('section');
      article.className = 'atlas-added-section';
      const header = document.createElement('div');
      header.className = 'atlas-section-header';
      const heading = document.createElement('h2');
      heading.textContent = headingText(section.heading);
      heading.contentEditable = 'plaintext-only';
      heading.setAttribute('aria-label','Section title');
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'atlas-section-toggle';
      const content = document.createElement('div');
      content.className = 'atlas-section-content';
      const formatted = renderFormatted(content, section.content);
      content.contentEditable = formatted ? 'true' : 'plaintext-only';
      content.setAttribute('aria-label','Section content');
      heading.addEventListener('input', () => { section.heading = heading.innerText; saveChat(); });
      content.addEventListener('paste',pastePlainText);
      content.addEventListener('input', () => { section.content = editedContent(content, formatted); saveChat(); });
      content.addEventListener('blur', () => {
        if (formatted) renderFormatted(content, section.content);
      });
      content.id = 'atlas-section-' + sectionsNode.children.length;
      toggle.setAttribute('aria-controls', content.id);
      function updateVisibility() {
        const collapsed = section.collapsed === true;
        content.hidden = collapsed;
        toggle.setAttribute('aria-expanded', String(!collapsed));
        toggle.setAttribute('aria-label', (collapsed ? 'Expand ' : 'Collapse ') + (section.heading || 'section'));
        toggle.textContent = collapsed ? '▸' : '▾';
      }
      toggle.addEventListener('click', () => {
        section.collapsed = section.collapsed !== true;
        updateVisibility();
        saveChat();
      });
      heading.addEventListener('input', updateVisibility);
      updateVisibility();
      if (weekly) {
        const check = document.createElement('input');
        check.type = 'checkbox';
        check.className = 'weekly-check';
        check.checked = section.done === true;
        check.setAttribute('aria-label','Mark target complete');
        check.addEventListener('change', () => {
          section.done = check.checked;
          article.classList.toggle('weekly-done',check.checked);
          updateWeeklyProgress();
          saveChat();
        });
        article.classList.toggle('weekly-done',check.checked);
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'weekly-remove';
        remove.textContent = 'Remove';
        remove.onclick = () => {
          if (!confirm('Remove this weekly target?')) return;
          state.sections = state.sections.filter(item => item !== section);
          saveChat(); renderSections();
        };
        header.append(check,toggle,heading,remove);
      } else {
        header.append(toggle,heading);
      }
      article.append(header,content);
      sectionsNode.append(article);
    }
    updateWeeklyProgress();
  }

  function pageSnapshot() {
    return {title:title.innerText, motivation:currentMotivation(),
      sections:state.sections.map(section => ({heading:section.heading,content:section.content,...(weekly ? {done:section.done===true} : {})}))};
  }

  function parseAnswer(text) {
    const candidate = text.trim().replace(/^\x60\x60\x60(?:json)?\s*/i,'').replace(/\s*\x60\x60\x60$/,'');
    try {
      const answer = JSON.parse(candidate);
      if (typeof answer.reply !== 'string') return {reply:text,proposal:null};
      let proposal = answer.proposal;
      if (!proposal || typeof proposal.title !== 'string' || !proposal.title.trim() ||
          typeof proposal.motivation !== 'string' || !Array.isArray(proposal.sections) ||
          !proposal.sections.every(section => section && typeof section.heading === 'string' &&
            section.heading.trim() && typeof section.content === 'string')) {
        proposal = null;
      }
      return {reply:answer.reply,proposal};
    } catch {
      return {reply:text,proposal:null};
    }
  }

  function renderChat() {
    transcript.replaceChildren();
    for (const message of state.messages) {
      const row = document.createElement('article');
      row.className = 'atlas-message atlas-' + message.role;
      const role = document.createElement('strong');
      role.textContent = message.role === 'user' ? 'You' : 'Assistant';
      const content = document.createElement('p');
      if (message.role === 'assistant') renderFormatted(content,message.content);
      else content.textContent = message.content;
      row.append(role,content);
      if (message.proposal && !message.applied) {
        const preview = document.createElement('details');
        const header = document.createElement('summary');
        header.textContent = 'Proposed page update';
        const copy = document.createElement('div');
        copy.className = 'atlas-proposal';
        const proposal = message.proposal;
        const previewTitle = document.createElement('h3');
        previewTitle.textContent = headingText(proposal.title);
        const previewMotivation = document.createElement('div');
        renderFormatted(previewMotivation,proposal.motivation);
        copy.append(previewTitle,previewMotivation);
        for (const section of proposal.sections) {
          const heading = document.createElement('h3');
          heading.textContent = headingText(section.heading);
          const body = document.createElement('div');
          renderFormatted(body,section.content);
          copy.append(heading,body);
        }
        const apply = document.createElement('button');
        apply.type = 'button';
        apply.textContent = 'Apply update';
        apply.onclick = () => {
          if (JSON.stringify(pageSnapshot()) !== message.base &&
              !confirm('The page has changed since this proposal was generated. Apply this older proposal?')) return;
          title.textContent = headingText(proposal.title);
          motivationFormatted = renderFormatted(motivation,proposal.motivation);
          motivation.contentEditable = motivationFormatted ? 'true' : 'plaintext-only';
          const oldSections = state.sections;
          state.sections = proposal.sections.map(section => ({
            ...section,
            collapsed: oldSections.find(old => old.heading === section.heading)?.collapsed === true,
            ...(weekly ? {done:oldSections.some(old => old.heading===section.heading && old.content===section.content && old.done===true)} : {})
          }));
          persistPage();
          message.applied = true;
          saveChat();
          renderSections();
          renderChat();
          status.textContent = 'Page updated and saved.';
        };
        preview.append(header,copy,apply);
        row.append(preview);
      } else if (message.applied) {
        const mark = document.createElement('small'); mark.textContent = 'Applied'; row.append(mark);
      }
      transcript.append(row);
    }
    transcript.scrollTop = transcript.scrollHeight;
  }

  function weeklyReviewContext() {
    if (!weekly) return '';
    const goals = [
      ['phd','Ph:D'],['embrace-industry','Embrace Industry'],
      ['understand-intelligence','Understand Intelligence'],
      ['yiming-the-landlord','Yiming the Landlord']
    ];
    function load(key) {
      try { return JSON.parse(localStorage.getItem(key)); }
      catch { return null; }
    }
    const context = goals.map(([id,name]) => {
      const page = load('life-atlas-page-'+id);
      const chat = load('life-atlas-chat-'+id);
      return {
        goal:name,
        motivation:page?.motivation || null,
        sections:Array.isArray(chat?.sections) ? chat.sections.map(({heading,content})=>({heading,content})) : []
      };
    });
    const last = load('life-atlas-chat-'+document.body.dataset.previousWeek);
    const previousTargets = Array.isArray(last?.sections)
      ? last.sections.map(({heading,content,done})=>({heading,content,done:done===true}))
      : [];
    return 'Available goal notes and previous-week targets (ask for missing context): '+
      JSON.stringify({goals:context,previousTargets});
  }

  async function submit(event) {
    event.preventDefault();
    const question = input.value.trim();
    const apiKey = credential.value.trim();
    const chosenModel = model.value.trim();
    if (!question || !apiKey || !chosenModel) {
      status.textContent = 'Enter a message, API key and model.';
      if (!apiKey) get('atlas-settings').open = true;
      return;
    }
    const currentPage = pageSnapshot();
    const base = JSON.stringify(currentPage);
    const history = state.messages.slice(-20).map(message =>
      ({role:message.role,content:message.role==='assistant' && message.proposal
        ? JSON.stringify({reply:message.content,proposal:message.proposal})
        : message.content}));
    const instructions = [
      weekly
        ? 'You are my weekly planning collaborator. Discuss the four major goals of my Life Atlas: Ph:D, Embrace Industry, Understand Intelligence, and Yiming the Landlord. Ask about last week’s outcomes, available time, and priorities. When we agree on targets, propose one section per concrete target. Use its heading as a clear action and its content for the linked goal, expected output, and useful execution steps. Preserve completed targets and avoid inventing progress or deadlines.'
        : 'You are my personal planning collaborator for one independent Life Atlas goal.',
      'Use the supplied current page and conversation as context. Ask questions when clarification helps.',
      'Answer in the language of my message. Respect my choices and avoid inventing personal facts.',
      'When I request a page revision, propose the complete updated page with the same title, motivation, and sections except for requested changes. You may add sections when I request new content.',
      'For discussion without a requested edit, set proposal to null.',
      'Use plain text or simple HTML headings, lists, and paragraphs in content. Section titles must be plain text.',
      'Return exactly a JSON object with reply (string), and proposal (null or an object with title string, motivation string, and sections array of objects with heading and content strings).',
      'The current page is authoritative. Earlier assistant proposals may not have been applied.',
      weeklyReviewContext(),
      'Current page: '+base
    ].join('\n');
    input.value = '';
    state.messages.push({role:'user',content:question});
    saveChat(); renderChat();
    send.disabled = true; input.disabled = true; get('atlas-clear-chat').disabled = true;
    status.textContent = 'Waiting for the assistant…';
    try {
      const response = await fetch('https://openrouter.ai/api/v1/chat/completions',{
        method:'POST',
        headers:{'Authorization':'Bearer '+apiKey,'Content-Type':'application/json'},
        body:JSON.stringify({model:chosenModel,messages:[
          {role:'system',content:instructions},...history,{role:'user',content:question}
        ],max_tokens:2048})
      });
      if (!response.ok) throw new Error('OpenRouter returned HTTP '+response.status);
      const result = await response.json();
      const text = result.choices?.[0]?.message?.content;
      if (typeof text !== 'string' || !text.trim()) throw new Error('The model returned an empty response.');
      const answer = parseAnswer(text);
      state.messages.push({role:'assistant',content:answer.reply,proposal:answer.proposal,base});
      saveChat(); renderChat();
      status.textContent = 'Ready';
    } catch (error) {
      state.messages.pop();
      input.value=question;
      saveChat(); renderChat();
      status.textContent = (error.message || 'Request failed') + '. Your message is ready to retry.';
    } finally {
      send.disabled=false; input.disabled=false; get('atlas-clear-chat').disabled=false; input.focus();
    }
  }

  if (weekly) {
    get('weekly-add').onclick = () => {
      state.sections.push({heading:'New target',content:'Goal and expected outcome',done:false});
      saveChat();renderSections();
      const heading = sectionsNode.lastElementChild.querySelector('h2');
      heading.focus();
    };
  }
  get('atlas-chat-form').addEventListener('submit',submit);
  get('atlas-clear-chat').addEventListener('click',()=>{
    if (!confirm('Clear this goal’s conversation history?')) return;
    state.messages=[]; saveChat(); renderChat();
  });
  renderSections(); renderChat();
})();
