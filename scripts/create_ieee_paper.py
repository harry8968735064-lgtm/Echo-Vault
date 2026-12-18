from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.section import WD_SECTION
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.enum.style import WD_STYLE_TYPE
from pathlib import Path
from tempfile import TemporaryDirectory

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt

OUT = Path(__file__).resolve().parents[1] / 'deliverables' / 'EchoVault_IEEE_Results_Paper.docx'
OUT.parent.mkdir(exist_ok=True)
doc = Document()
sec = doc.sections[0]
sec.top_margin = Inches(.68); sec.bottom_margin = Inches(.62)
sec.left_margin = Inches(.72); sec.right_margin = Inches(.72)
sect = sec._sectPr
cols = OxmlElement('w:cols'); cols.set(qn('w:num'), '1')
sect.append(cols)

styles = doc.styles
normal = styles['Normal']; normal.font.name = 'Times New Roman'; normal._element.rPr.rFonts.set(qn('w:ascii'), 'Times New Roman'); normal._element.rPr.rFonts.set(qn('w:hAnsi'), 'Times New Roman'); normal.font.size = Pt(9)
normal.paragraph_format.space_after = Pt(3); normal.paragraph_format.line_spacing = 1.05
normal.paragraph_format.widow_control = True
for name, size in [('Title', 17), ('Heading 1', 10.5), ('Heading 2', 9)]:
    style = styles[name]; style.font.name = 'Times New Roman'; style._element.rPr.rFonts.set(qn('w:ascii'), 'Times New Roman'); style._element.rPr.rFonts.set(qn('w:hAnsi'), 'Times New Roman'); style.font.size = Pt(size); style.font.bold = True; style.font.color.rgb = RGBColor(0, 0, 0)
    style.paragraph_format.space_before = Pt(8); style.paragraph_format.space_after = Pt(3)
    style.paragraph_format.keep_with_next = True

def set_cell_shading(cell, fill):
    tcPr = cell._tc.get_or_add_tcPr(); shd = OxmlElement('w:shd'); shd.set(qn('w:fill'), fill); tcPr.append(shd)
def set_cell_margin(cell, top=80, start=100, bottom=80, end=100):
    tc = cell._tc; tcPr = tc.get_or_add_tcPr(); tcMar = tcPr.first_child_found_in('w:tcMar')
    if tcMar is None: tcMar = OxmlElement('w:tcMar'); tcPr.append(tcMar)
    for side, val in [('top',top),('start',start),('bottom',bottom),('end',end)]:
        node = tcMar.find(qn(f'w:{side}'))
        if node is None: node = OxmlElement(f'w:{side}'); tcMar.append(node)
        node.set(qn('w:w'), str(val)); node.set(qn('w:type'), 'dxa')
def add_table(headers, rows, widths=None):
    table = doc.add_table(rows=1, cols=len(headers)); table.alignment = WD_TABLE_ALIGNMENT.CENTER; table.style = 'Table Grid'
    table.autofit = False
    table.allow_autofit = False
    for i, h in enumerate(headers):
        c = table.rows[0].cells[i]; c.text = h; set_cell_shading(c, '1F4E79'); c.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER; set_cell_margin(c)
        trPr = table.rows[0]._tr.get_or_add_trPr()
        tblHeader = OxmlElement('w:tblHeader'); tblHeader.set(qn('w:val'), 'true'); trPr.append(tblHeader)
        for r in c.paragraphs[0].runs: r.font.name='Times New Roman'; r.font.size=Pt(7.2); r.font.bold=True; r.font.color.rgb=RGBColor(255,255,255)
        if widths: c.width = Inches(widths[i])
    for ri, row in enumerate(rows):
        cells = table.add_row().cells
        for i, value in enumerate(row):
            cells[i].text = value; set_cell_margin(cells[i]); cells[i].vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
            if ri % 2 == 1: set_cell_shading(cells[i], 'EEF4F8')
            if widths: cells[i].width = Inches(widths[i])
            for p in cells[i].paragraphs:
                p.paragraph_format.space_after = Pt(0)
                p.paragraph_format.keep_together = True
                for r in p.runs: r.font.name='Times New Roman'; r.font.size=Pt(7.3)
        cant_split = OxmlElement('w:cantSplit')
        cells[0]._tc.getparent().get_or_add_trPr().append(cant_split)
    doc.add_paragraph().paragraph_format.space_after=Pt(1)
    return table
def p(text='', bold_lead=None, italic=False):
    para=doc.add_paragraph(); para.alignment=WD_ALIGN_PARAGRAPH.JUSTIFY
    if bold_lead and text.startswith(bold_lead):
        r=para.add_run(bold_lead); r.bold=True; para.add_run(text[len(bold_lead):])
    else: para.add_run(text)
    para.paragraph_format.keep_together = False
    for r in para.runs:
        r.font.name='Times New Roman'; r._element.rPr.rFonts.set(qn('w:ascii'),'Times New Roman'); r.font.size=Pt(9); r.italic=italic
    return para
def h(text): doc.add_paragraph(text, style='Heading 1')
def h2(text): doc.add_paragraph(text, style='Heading 2')
def page(): doc.add_page_break()
def add_figure(path, caption):
    figure = doc.add_paragraph()
    figure.alignment = WD_ALIGN_PARAGRAPH.CENTER
    figure.add_run().add_picture(str(path), width=Inches(3.15))
    caption_para = doc.add_paragraph()
    caption_para.alignment = WD_ALIGN_PARAGRAPH.CENTER
    caption_run = caption_para.add_run(caption)
    caption_run.font.name = 'Times New Roman'
    caption_run.font.size = Pt(8)
    caption_run.bold = True
    caption_para.paragraph_format.space_after = Pt(4)

def create_result_figures(directory):
    test_fig, test_ax = plt.subplots(figsize=(6.3, 3.2), dpi=180)
    test_names = ['Node API/\nfrontend', 'Python\ncompatibility', 'AI service']
    test_counts = [27, 36, 18]
    bars = test_ax.bar(test_names, test_counts, color=['#1F4E79', '#4F81BD', '#C69214'])
    test_ax.set_title('Deterministic validation results', fontsize=11, weight='bold')
    test_ax.set_ylabel('Passing tests')
    test_ax.set_ylim(0, 40)
    test_ax.grid(axis='y', alpha=0.25)
    test_ax.set_axisbelow(True)
    for bar, count in zip(bars, test_counts):
        test_ax.text(bar.get_x() + bar.get_width() / 2, count + 0.8, str(count),
                     ha='center', va='bottom', fontsize=9, weight='bold')
    test_fig.tight_layout()
    test_path = directory / 'test-results.png'
    test_fig.savefig(test_path, bbox_inches='tight')
    plt.close(test_fig)

    bundle_fig, bundle_ax = plt.subplots(figsize=(6.3, 3.2), dpi=180)
    bundle_names = ['JavaScript', 'CSS']
    bundle_sizes = [374.19, 55.09]
    bars = bundle_ax.bar(bundle_names, bundle_sizes, color=['#1F4E79', '#C69214'], width=0.55)
    bundle_ax.set_title('Production bundle output', fontsize=11, weight='bold')
    bundle_ax.set_ylabel('Uncompressed size (kB)')
    bundle_ax.grid(axis='y', alpha=0.25)
    bundle_ax.set_axisbelow(True)
    for bar, size in zip(bars, bundle_sizes):
        bundle_ax.text(bar.get_x() + bar.get_width() / 2, size + 8, f'{size:.2f}',
                       ha='center', va='bottom', fontsize=9, weight='bold')
    bundle_fig.tight_layout()
    bundle_path = directory / 'bundle-results.png'
    bundle_fig.savefig(bundle_path, bbox_inches='tight')
    plt.close(bundle_fig)
    return test_path, bundle_path

# Header and footer
header = sec.header.paragraphs[0]; header.alignment=WD_ALIGN_PARAGRAPH.RIGHT; run=header.add_run('EchoVault | Project Manuscript'); run.font.name='Times New Roman'; run.font.size=Pt(8); run.font.italic=True
footer=sec.footer.paragraphs[0]; footer.alignment=WD_ALIGN_PARAGRAPH.CENTER
run=footer.add_run('IEEE Style Project Paper  |  EchoVault  |  '); run.font.name='Times New Roman'; run.font.size=Pt(8)
field = OxmlElement('w:fldSimple'); field.set(qn('w:instr'), 'PAGE'); footer._p.append(field)

# PAGE 1
meta = doc.add_paragraph(); meta.alignment = WD_ALIGN_PARAGRAPH.LEFT
meta.paragraph_format.space_after = Pt(6)
meta_run = meta.add_run('Project manuscript prepared in IEEE Access-style format\n')
meta_run.font.name = 'Times New Roman'; meta_run.font.size = Pt(8); meta_run.font.italic = True
meta_run = meta.add_run('Digital Time Capsule and Private Multimodal Memory Archive')
meta_run.font.name = 'Times New Roman'; meta_run.font.size = Pt(8)
title=doc.add_paragraph(style='Title'); title.alignment=WD_ALIGN_PARAGRAPH.CENTER; title.paragraph_format.space_after=Pt(8); title.add_run('EchoVault: A Secure Digital Time Capsule for Multimodal Personal Memories')
author=doc.add_paragraph(); author.alignment=WD_ALIGN_PARAGRAPH.CENTER; author.paragraph_format.space_after=Pt(3)
author_run = author.add_run('DIVANSH SHARMA'); author_run.font.name='Times New Roman'; author_run.font.size=Pt(10); author_run.font.bold=True
affiliation=doc.add_paragraph(); affiliation.alignment=WD_ALIGN_PARAGRAPH.CENTER; affiliation.paragraph_format.space_after=Pt(2)
aff_run=affiliation.add_run('Independent Software Engineering Project, India'); aff_run.font.name='Times New Roman'; aff_run.font.size=Pt(9)
contact=doc.add_paragraph(); contact.alignment=WD_ALIGN_PARAGRAPH.CENTER; contact.paragraph_format.space_after=Pt(8)
contact_run=contact.add_run('Corresponding author: Divansh Sharma'); contact_run.font.name='Times New Roman'; contact_run.font.size=Pt(8.5); contact_run.font.italic=True
support=doc.add_paragraph(); support.alignment=WD_ALIGN_PARAGRAPH.LEFT; support.paragraph_format.space_after=Pt(5)
support_run=support.add_run('This work was developed as an independent implementation and evaluation of a privacy-focused personal memory archive.'); support_run.font.name='Times New Roman'; support_run.font.size=Pt(8)
p('Abstract—EchoVault is a web application built around a simple idea: a person should be able to save something today and choose when to see it again. A capsule can contain text, photographs, voice notes, or video, and it stays closed until its scheduled unlock time. The project combines a React frontend, a Node.js API, SQLite, private file storage, notifications, and optional local AI features. This paper explains how the application is organized, how the lock is enforced, how media is handled, and how the implementation was tested. The emphasis is on practical engineering choices rather than on treating AI as a replacement for the owner’s memory or judgment.')
p('Index Terms—digital time capsule, personal archive, multimodal memory, private media, access control, semantic search.', bold_lead='Index Terms—')

# Continue with the IEEE two-column body after the full-width first-page material.
body_section = doc.add_section(WD_SECTION.CONTINUOUS)
body_section.top_margin = Inches(.68); body_section.bottom_margin = Inches(.62)
body_section.left_margin = Inches(.72); body_section.right_margin = Inches(.72)
body_cols = body_section._sectPr.xpath('./w:cols')[0]
body_cols.set(qn('w:num'), '2'); body_cols.set(qn('w:space'), '360')
body_section.header.is_linked_to_previous = True
body_section.footer.is_linked_to_previous = True
h('I. INTRODUCTION')
p('Most digital products encourage people to share immediately. EchoVault is intentionally different. It gives a user a place to write down a moment, add a recording, or save a photograph without asking them to publish it now. The memory becomes available at a date chosen by its owner. Supporting several media types matters here because people do not remember their lives only through paragraphs.')
p('The difficult part is not creating a form or saving a file. The difficult part is making the promise of “not yet” true. A locked capsule should still appear in the owner’s timeline with its title and countdown, but its memory records and media bytes must not be returned by an API request. Once the scheduled time has passed, the same capsule can be opened and used normally.')
p('This paper describes the working implementation in the repository. The Node service is the main application path because it serves the frontend, owns the SQLite database, and controls private media access. A Python FastAPI implementation is also retained for compatibility with the earlier project workflow.')
page()

# PAGE 2
h('II. RELATED WORK AND DESIGN CONTEXT')
p('The project started with five practical goals. A new user should be able to create a capsule without learning the storage model. The capsule should accept more than plain text. A locked item should be protected by the server, not merely hidden by the browser. Unlocked memories should be easy to revisit. Finally, the application should be possible to run locally without first setting up a large cloud stack.')
add_table(['Goal','Implementation decision','Observable result'],[
['Future access','UTC unlock timestamps and server-side status checks','Locked memories are not returned by capsule or media endpoints.'],
['Multimodal capture','Text, image, audio, and video memory types','A single capsule can retain notes and recorded or uploaded media.'],
['Private ownership','JWT-authenticated owner checks on all archive routes','One account cannot read another account\'s capsules or media.'],
['Useful rediscovery','Explorer, insights, and memory chat for unlocked items','Owners can search and reflect after unlock.'],
['Deployment simplicity','Node built-in HTTP and SQLite with filesystem media','The primary system can run without a separate database server.'],
], [1.0, 2.0, 2.55])
h2('A. User Roles and Primary Flows')
p('A normal session begins with registration or sign-in. The user then names a capsule, chooses its visual atmosphere, adds memories, and selects an unlock date. The dashboard shows what exists, how many memories have been saved, and which capsule will open next. Showing a sealed capsule without showing its contents is deliberate: the owner can remember that it exists without being able to read it early. Administration is a separate, limited role for account and operational views; it does not bypass archive ownership checks.')
h2('B. Scope and Constraints')
p('SQLite is the database used by the running application. The repository also contains a PostgreSQL schema, but that schema is preparation for a possible future migration rather than the current storage engine. Filesystem media works well for local development and a single server. Running several application instances would require shared object storage. The AI features are deliberately limited to search, summaries, and retrieval; they are not presented as medical, legal, or psychological advice.')
h2('C. Time Semantics')
p('Unlock times are saved as ISO 8601 UTC values. The browser converts them for display, so a change of time zone does not change the appointment itself. A background scheduler checks due capsules and changes the status only after the stored instant has passed. The countdown in the interface is useful feedback, but the server makes the final access decision.')
page()

# PAGE 3
h('III. SYSTEM METHODOLOGY')
p('The application has four main pieces: the browser client, the Node API, the SQLite database, and a private media directory. An optional local AI service handles embeddings and other small analysis tasks. React and Vite provide the screens for the dashboard, capsule wizard, archive, recording studios, profile, settings, and administration. The Node server exposes authenticated routes under /api/v1 and can serve the built frontend. Media is kept outside public web assets and is addressed through generated identifiers rather than user-supplied paths.')
add_table(['Layer','Core responsibility','Key boundary'],[
['React Vite client','Capture, navigation, display, countdown, and playback','Does not decide whether a memory is authorized.'],
['Node API','Authentication, ownership checks, capsule lifecycle, media delivery','Applies locked-state and user checks before returning records.'],
['SQLite database','Capsules, memories, notifications, conversations, audit state','Foreign-key relationships preserve archive ownership.'],
['Media storage','Validated image, audio, and video bytes','Files are served only through authenticated media routes.'],
['Local AI service','Embeddings, semantic search, mood summary, image descriptions','Receives bounded, authorized content for the requested operation.'],
], [1.1, 2.1, 2.35])
h2('A. Capsule Lifecycle')
p('A capsule is created with a title, description, creation time, unlock time, and status. A future unlock time creates a LOCKED capsule. Every memory stores a capsule identifier, so the relationship is explicit in the database. The dashboard can show the memory count of a locked capsule, but it does not return the locked memory payload. When the due-capsule worker finds an eligible record, it changes the status, creates an in-app notification, and may enqueue an email according to the owner’s preferences. The owner can then load the memories and their associated media.')
h2('B. Error Handling and Resilience')
p('The frontend distinguishes archive loading, ready, and error states and offers retry actions when a request fails. Recording controls provide direct permission feedback if a microphone or camera cannot be accessed. The media API validates content type, signature, and maximum size before it saves bytes. Media persistence uses temporary-file writes followed by atomic rename, reducing the likelihood of an incomplete media asset appearing as a completed upload.')
h2('C. Compatibility Boundary')
p('A FastAPI application remains in the repository to support an earlier API workflow and its test suite. It uses a separate compatibility database and is not the default frontend target. Maintaining this boundary makes the current production design explicit while preserving the earlier implementation for regression and migration work.')
page()

# PAGE 4
h('IV. SYSTEM ARCHITECTURE AND SECURITY CONTROLS')
p('The archive model centers on user ownership. A user owns many capsules; each capsule owns many memories. A memory may reference a media asset. Conversations, notifications, email delivery records, revoked tokens, and administrator audit events are also associated with application identities. Foreign keys and indexed ownership fields allow the API to locate a record efficiently and verify that it belongs to the authenticated account.')
add_table(['Entity','Selected fields','Purpose'],[
['users','id, email, role, account status, preferences','Identity, notification preferences, and account control.'],
['capsules','owner id, title, unlock at, status','Time-lock policy and archive grouping.'],
['memories','capsule id, type, content text, media URL','Multimodal record linked to its capsule.'],
['media assets','memory id, storage key, MIME type, byte size','Private file metadata and safe retrieval reference.'],
['notifications','user id, type, read state','Capsule lifecycle and archive activity feedback.'],
['conversations','user id, messages, references','Scoped retrieval-oriented reflection history.'],
], [1.0, 2.0, 2.55])
h2('A. Authentication and Authorization')
p('After login, the primary API issues a signed JSON Web Token [1]. Each request presents that token, and the server checks its signature, expiry, revocation state, and the account status. Capsule routes compare the authenticated user with the capsule owner. Memory routes first find the parent capsule and then repeat the ownership check. That extra lookup is important: knowing an identifier must never be enough to read another person’s archive.')
h2('B. Locked Content and Media')
p('Locked is a server state, not just a label on a card. The memory-list route refuses to return entries for a locked capsule. The media route performs its own owner and unlock checks before opening a file. The frontend hides the cards as well, which makes the experience less confusing, but that is not relied on for security. The API remains the actual boundary.')
h2('C. Input and Storage Validation')
p('Uploads are decoded and checked against both the declared MIME type and the file signature. Images, video, and audio have separate size limits. The storage layer creates its own identifiers and extensions, so a filename supplied by a user cannot become a filesystem path. These checks address ordinary but important failure cases: malformed data URLs, oversized uploads, path traversal, and a file whose contents do not match its label.')
page()

# PAGE 5
h('V. IMPLEMENTATION AND MULTIMODAL CAPTURE')
p('The interface keeps a dark, warm-gold visual style, but each screen is shaped around the task at hand. The dashboard shows summary cards and a capsule timeline. The written-memory view behaves like a small reading shelf. The voice studio puts recording, playback, naming, and destination selection together. The video studio adds camera preview and a review step. Keeping these flows separate made the controls easier to understand than putting every media type into one crowded form.')
h2('A. Capsule Creation')
p('The capsule wizard breaks creation into four steps: name the chapter, choose an atmosphere, add memories, and set the unlock date. Text can be entered directly. Photos and videos are prepared in the browser before submission, while voice notes use MediaRecorder when the browser supports it. The user can remove an item before saving the capsule. On submit, the API creates the capsule and its linked memory rows together.')
h2('B. Dedicated Memory Views')
p('The written-memory page searches only unlocked text and shows each result with its title, date, and mood label. Voice and video pages use the browser’s native playback controls and list only recordings that are available. The recording studios also require an unlocked destination capsule before saving. Without that check, a new recording could accidentally become a way around the capsule’s lock.')
add_table(['View','Interaction','Accessibility and failure behavior'],[
['Written memories','Search and read unlocked notes','Search field has a clear label and empty-state message.'],
['Voice studio','Record, stop, review, title, select capsule, save','Reports unsupported recording or denied microphone permission.'],
['Video studio','Preview camera, record, review, title, select capsule, save','Reports unavailable camera or microphone permission.'],
['Capsule detail','Read unlocked contents or monitor countdown','Locked state explains why content is unavailable.'],
], [1.15, 2.0, 2.4])
h2('C. Responsive Quality')
p('The stylesheet includes breakpoints for navigation, cards, tables, recording layouts, and media playback. Long titles wrap inside their cards, grids reduce to one or two columns on smaller screens, and keyboard focus remains visible. These are small details, but an archive is likely to be revisited on a phone as often as it is created on a desktop.')
page()

# PAGE 6
h('VI. AI-ASSISTED ARCHIVE FEATURES')
p('AI is used here as an optional way to navigate an archive, not as an authority on the person who created it. Text memories can be embedded for semantic search. Unlocked memories can also be summarized or supplied as context for a retrieval-based conversation. The mood view uses text sentiment signals and labels them clearly as signals rather than as a mental-health assessment.')
h2('A. Semantic Retrieval')
p('The local AI service currently uses BAAI bge-small-en-v1.5 embeddings with 384 dimensions. For each memory, the Node application records the vector together with the model name, dimensions, status, attempt count, and a safe error value when needed. Search is limited to the current owner’s unlocked memories. If a vector is missing or invalid, it can be retried in batches instead of silently making the memory disappear from the archive.')
h2('B. Past Self Conversation')
p('The chat feature retrieves relevant memories and keeps references in the conversation history. It is retrieval-only by design: the response is based on the user’s own saved material rather than being presented as open-ended personal advice. When history is loaded, media references are checked again. An old reference therefore cannot expose a file that has changed ownership or is still inside a locked capsule.')
h2('C. Image Analysis and Privacy')
p('Image analysis runs incrementally through the configured local service. The application stores the analysis status, description, attempt count, error, timestamp, and content hash. An unchanged image can reuse a successful result, while a failed attempt stays visible and retryable. The feature does not identify people, infer emotions, or claim to understand hidden details. Audio and video are stored for playback; this version does not transcribe them or extract video keyframes.')
add_table(['Feature','Input scope','Privacy guardrail'],[
['Semantic search','Unlocked memories owned by current user','Owner and status filters apply before retrieval.'],
['Mood summary','Unlocked text only','Displayed as a text signal, not a diagnosis.'],
['Image description','Local stored image bytes','No identity or emotion claims.'],
['Past self chat','Retrieved authorized snippets and media references','References are rechecked when displayed.'],
], [1.15, 2.05, 2.35])
# PAGE 7
h('VII. EXPERIMENTAL SETUP AND EVALUATION')
p('The repository includes repeatable checks for the Node API, email behavior, dashboard calculations, countdown conversion, frontend type checking, and the production build. Tests use temporary databases and mock AI or email services when those services are not the subject of the test. This keeps the results predictable and prevents a test run from sending a real email or changing a working archive.')
add_table(['Verification area','Representative checks','Expected property'],[
['Authentication','Registration, login, persistence, owner scope, disabled accounts','Only valid active accounts receive archive access.'],
['Capsules and memories','Create, update, delete, status, ownership, locked-state access','Capsule contents remain protected until unlock.'],
['Media','MIME and signature checks, private route, migration, deletion','Stored files are valid, private, and safely removed with records.'],
['Notifications and email','Unlock event, preferences, retry state, disabled configuration','Lifecycle feedback is recorded without exposing memory content.'],
['Dashboard utilities','Countdown, timezone behavior, upcoming-unlock count, mood series','Client summaries reflect server timestamps and current data.'],
['Build quality','TypeScript compile and Vite production build','Routes and components integrate without compile errors.'],
], [1.15, 2.15, 2.25])
h2('A. Security-Oriented Scenarios')
p('The negative cases are as important as the happy path. A user must not fetch another account’s capsule. A direct media request must fail while its capsule is locked. A malformed data URL must not be stored as an asset. A disabled account must not keep using an old session. These cases are included because a private-memory application is judged by what it refuses to reveal as much as by what it displays.')
h2('B. Observed Limitations')
p('The file store is intentionally simple and suits one coordinated application instance. A distributed deployment would need shared media storage, tested backups, and a migration plan. The AI service may also be unavailable or slow. In that case, the original memory is kept and its analysis or embedding status is marked for retry rather than making the user save the memory again. Recording support still depends on browser capability and device permissions.')
h2('C. Acceptance Criteria')
p('For the current scope, the important acceptance test is straightforward: a user can create a sealed capsule, add supported media, see the correct countdown, receive no contents before the unlock instant, retrieve private media after unlock, and search only their own available archive. These checks connect the visible workflow to the security boundaries described above.')
h2('D. Measured Results')
p('The complete local validation run completed successfully. The Node and frontend regression group passed 27 tests, the isolated Python compatibility suite passed 36 tests, and the deterministic AI-service suite passed 18 tests, for 81 passing tests overall. The frontend TypeScript check and Vite production build also completed successfully; Vite transformed 2,862 modules and produced the principal JavaScript and CSS assets shown in Fig. 2. These results are implementation verification results from the repository test suites, not a claim of general user-population performance.')
with TemporaryDirectory() as figure_directory:
    test_figure, bundle_figure = create_result_figures(Path(figure_directory))
    add_figure(test_figure, 'Fig. 1. Passing tests by deterministic validation suite.')
    add_figure(bundle_figure, 'Fig. 2. Principal uncompressed frontend bundle sizes reported by Vite.')
add_table(['Result','Observed value','Interpretation'],[
['Node API and frontend regressions','27 / 27 passed','Core application and frontend utility checks passed.'],
['Python compatibility API','36 / 36 passed','Compatibility API checks passed in an isolated database.'],
['AI service','18 / 18 passed','Deterministic AI endpoint checks passed without model download.'],
['Frontend production build','2,862 modules; JavaScript 374.19 kB','TypeScript and Vite compilation completed successfully.'],
], [1.35, 1.65, 2.4])
page()

# PAGE 8
h('VIII. DEPLOYMENT AND REPRODUCIBILITY')
p('The application can be reproduced on a local development machine with a small number of explicit steps. The main service requires Node.js 24 or newer because it uses the built-in node:sqlite module. The frontend is compiled with Vite and TypeScript, and the production server can serve the compiled files with the API. Python 3.11 is used separately for the compatibility API and local AI service. Keeping these environments separate makes it clear which part of the system is being tested.')
h2('A. Build and Run Procedure')
p('A clean setup installs the root and frontend dependencies, builds the frontend, copies the environment template, and starts the Node server. Local runs bind to loopback by default; deployment settings can change the host and port. The health endpoint gives an operator a quick readiness check. During development, Vite can run separately and point to the configured API URL.')
add_table(['Stage','Command or configuration','Verification'],[
['Dependency installation','npm ci and npm ci --prefix frontend','Lockfiles define repeatable package versions.'],
['Frontend build','npm --prefix frontend run build','TypeScript compilation and Vite bundling complete.'],
['Application start','node backend/server.mjs','Server reports its bound host and port.'],
['Health check','GET /api/v1/health','API responds without an authenticated session.'],
['Optional AI service','Python 3.11 and ai-service/requirements.txt','Embedding and local analysis endpoints are available.'],
], [1.25, 2.25, 2.2])
h2('B. Configuration and Recovery')
p('Secrets and deployment choices are kept in environment variables rather than in source files. This includes the JWT signing secret, database path, media directory, CORS origins, port, and optional AI endpoint. A real deployment should use a long random secret, allow only known origins, and back up the database and media directory together. Restoring only the database would leave records pointing at missing files.')
h2('C. Data Migration and Portability')
p('An SQLite-to-MongoDB import utility and a PostgreSQL schema artifact are included in the repository, but the live API still uses SQLite. For that reason, the documented deployment should be evaluated against SQLite unless a migration is being tested intentionally. Any future migration must preserve identifiers, ownership, unlock times, media references, and embedding metadata. An encrypted export would make moving an archive safer without passing its contents around as plain text.')
page()

# PAGE 9
h('IX. SECURITY, ETHICS, AND DISCUSSION')
p('A time capsule can contain very personal information. Its threat model therefore includes ordinary web attacks as well as accidental disclosure caused by a confusing product flow. The main assets are memory text, media files, credentials, unlock schedules, and chat history. The relevant threats include an unauthenticated requester, a logged-in user trying another identifier, a stolen browser session, and poorly handled backups. The current design addresses these risks with authentication, ownership checks, input validation, private storage, and visible failure states.')
h2('A. Threat-to-Control Mapping')
add_table(['Threat','Relevant control','Residual consideration'],[
['Cross-account object access','Owner checks on capsules, memories, media, and conversations','Authorization logic must remain covered as new routes are added.'],
['Premature locked-content disclosure','Server-side unlock checks before memory or media retrieval','Backups and logs must also avoid plaintext memory content.'],
['Path traversal or unsafe upload','Generated storage keys, MIME/signature checks, size limits','Operational permissions still matter on the media directory.'],
['Credential or token misuse','Password hashing, signed tokens, revocation, account status checks','HTTPS and secure secret management are deployment duties.'],
['Misleading AI interpretation','Retrieval-only chat and text-signal disclaimers','Users should retain control over deletion and export.'],
], [1.55, 2.45, 1.7])
h2('B. Privacy and Human Factors')
p('A generated mood summary should not look like a diagnosis, and an image description should not pretend to reveal facts that are not visible. The interface labels sentiment as a text signal and keeps image claims narrow. A user should also be able to tell what is stored, when it will open, and which optional AI operation is running. Consent would be especially important for future transcription or cloud processing because a recording may include people other than the capsule owner.')
h2('C. Maintainability and Extension Boundaries')
p('Route handling, persistence, media validation, notifications, and AI calls are kept in separate parts of the codebase. That makes it possible to test a different database, storage adapter, or model without redesigning the screens. Any new feature should keep three rules intact: records belong to an owner, locked content is filtered before retrieval, and failures are shown as failures rather than turned into an empty success response.')
h2('D. Discussion')
p('The project deliberately favors a dependable core over a large amount of automation. For private memories, a smaller assistant with clear authorization is safer than a feature that silently analyzes every upload. Local processing does require more setup and may be slower on modest hardware. The benefit is that the cost is visible, the data path is easier to explain, and the privacy boundary is easier to review.')
# PAGE 10
h('X. CONCLUSION AND FUTURE WORK')
p('EchoVault shows one practical way to build a private archive around a future date. The useful combination is not a single new algorithm; it is the connection between a simple capsule workflow, server-enforced locking, private media, and tools for looking back after unlock. The important decision—the moment a memory becomes available—belongs in the database and authorization path, not only in the browser.')
p('The implementation also shows that text, images, voice, and video can share one capsule model without making the lock weaker. The media subsystem validates the bytes and keeps them outside public frontend assets. AI features receive only authorized unlocked content, and their status records show when work failed or needs a retry. Those choices make the system easier for a user to understand and easier for a developer to inspect.')
p('The next useful steps would be a reviewed PostgreSQL migration, shared object storage for multiple instances, encrypted backup and recovery procedures, optional end-to-end encryption, and broader accessibility testing. Later versions could add transcription with explicit consent, retention controls, and an encrypted portable export. Whatever is added, the central rule should remain unchanged: the owner decides when a memory can be revisited.')
h('REFERENCES')
refs=[
'[1] M. Jones, J. Bradley, and N. Sakimura, “JSON Web Token (JWT),” RFC 7519, Internet Engineering Task Force, May 2015.',
'[2] OWASP Foundation, “Authentication Cheat Sheet,” OWASP Cheat Sheet Series, 2024. [Online]. Available: https://cheatsheetseries.owasp.org/',
'[3] React Team, “React Documentation,” 2026. [Online]. Available: https://react.dev/',
'[4] Vite Team, “Vite Documentation,” 2026. [Online]. Available: https://vite.dev/',
'[5] SQLite Consortium, “SQLite Documentation,” 2026. [Online]. Available: https://sqlite.org/docs.html',
'[6] EchoVault Project, “Digital Time Capsule Repository Documentation,” 2026.',
]
for ref in refs:
    para=doc.add_paragraph(ref); para.paragraph_format.left_indent=Inches(.16); para.paragraph_format.first_line_indent=Inches(-.16); para.paragraph_format.space_after=Pt(3); para.alignment=WD_ALIGN_PARAGRAPH.JUSTIFY
    for r in para.runs: r.font.name='Times New Roman'; r.font.size=Pt(8.5)

doc.core_properties.title = 'EchoVault A Secure Digital Time Capsule for Multimodal Personal Memories'
doc.core_properties.author = 'Divansh Sharma'
doc.core_properties.subject = 'IEEE style project paper'
doc.save(OUT)
print(OUT)
