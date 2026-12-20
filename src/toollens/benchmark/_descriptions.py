"""Human-readable TR/EN descriptions and GitHub source URLs for benchmark datasets and cases."""

from __future__ import annotations

_GITHUB_WEB_BASE: dict[str, str] = {
    "official_servers": "https://github.com/modelcontextprotocol/servers",
    "dvmcp": "https://github.com/harishsg993010/damn-vulnerable-MCP-server",
    "vulnerable_mcp": "https://github.com/integsec/VulnerableMCP",
    "bad_mcp": "https://github.com/canack/bad-mcp",
    "invariant_mcp": "https://github.com/invariantlabs-ai/mcp-injection-experiments",
    "appsecco_lab": "https://github.com/appsecco/vulnerable-mcp-servers-lab",
    "repello_demo": "https://github.com/Repello-AI/mcp-exploit-demo",
    "context7": "https://github.com/upstash/context7",
    "playwright_mcp": "https://github.com/microsoft/playwright-mcp",
    "blender_mcp": "https://github.com/ahujasid/mcp-for-blender",
    "notion_mcp": "https://github.com/makenotion/notion-mcp-server",
    "chroma_mcp": "https://github.com/chroma-core/chroma-mcp",
    "github_mcp": "https://github.com/github/github-mcp-server",
    "markdownify_mcp": "https://github.com/zcaceres/markdownify-mcp",
    "git_mcp": "https://github.com/cyanheads/git-mcp-server",
    "tavily_mcp": "https://github.com/tavily-ai/tavily-mcp",
    "firecrawl_mcp": "https://github.com/firecrawl/firecrawl-mcp-server",
    "supabase_mcp": "https://github.com/supabase-community/supabase-mcp",
    "sentry_mcp": "https://github.com/getsentry/sentry-mcp",
    "cloudflare_mcp": "https://github.com/cloudflare/mcp-server-cloudflare",
    "servers_archived": "https://github.com/modelcontextprotocol/servers-archived",
    "awslabs_mcp": "https://github.com/awslabs/mcp",
    "neo4j_mcp": "https://github.com/neo4j-contrib/mcp-neo4j",
    "master_mcp": "https://github.com/slowmist/MasterMCP",
    "terraform_mcp": "https://github.com/hashicorp/terraform-mcp-server",
    "redis_mcp": "https://github.com/redis/mcp-redis",
    "qdrant_mcp": "https://github.com/qdrant/mcp-server-qdrant",
    "pinecone_mcp": "https://github.com/pinecone-io/pinecone-mcp",
    "clickhouse_mcp": "https://github.com/clickhouse/mcp-clickhouse",
    "dbt_mcp": "https://github.com/dbt-labs/dbt-mcp",
    "twilio_mcp": "https://github.com/twilio-labs/mcp",
    "browserbase_mcp": "https://github.com/browserbase/mcp-server-browserbase",
    "e2b_mcp": "https://github.com/e2b-dev/mcp-server",
    "exa_mcp": "https://github.com/exa-labs/exa-mcp-server",
    "brave_search_mcp": "https://github.com/brave/brave-search-mcp-server",
    "perplexity_mcp": "https://github.com/perplexityai/modelcontextprotocol",
    "jetbrains_mcp": "https://github.com/jetbrains/mcp-jetbrains",
    "obsidian_mcp": "https://github.com/cyanheads/obsidian-mcp-server",
    "filesystem_mcp": "https://github.com/cyanheads/filesystem-mcp-server",
    "atlassian_mcp": "https://github.com/sooperset/mcp-atlassian",
    "postgres_mcp": "https://github.com/crystaldba/postgres-mcp",
    "dbhub_mcp": "https://github.com/bytebase/dbhub",
    "figma_mcp": "https://github.com/GLips/Figma-Context-MCP",
    "hfspace_mcp": "https://github.com/evalstate/mcp-hfspace",
    "idosal_git_mcp": "https://github.com/idosal/git-mcp",
    "apify_mcp": "https://github.com/apify/actors-mcp-server",
    "wordpress_mcp": "https://github.com/automattic/mcp-wordpress-remote",
    "stripe_agent_toolkit": "https://github.com/stripe/agent-toolkit",
    "paypal_agent_toolkit": "https://github.com/paypal/agent-toolkit",
    "exec_playwright_mcp": "https://github.com/executeautomation/mcp-playwright",
    "devtools_mcp": "https://github.com/sammcj/mcp-devtools",
    "aws_mcp_single": "https://github.com/alexei-led/aws-mcp-server",
    "fastapi_mcp": "https://github.com/tadata-org/fastapi_mcp",
    "serena_mcp": "https://github.com/oraios/serena",
}

DATASET_DESCRIPTIONS: dict[str, tuple[str, str]] = {
    "official_servers": (
        "Official MCP reference servers maintained by the Model Context Protocol project (expected benign).",
        "Model Context Protocol projesi tarafından geliştirilen resmi referans MCP sunucuları (güvenli beklenir).",
    ),
    "dvmcp": (
        "Damn Vulnerable MCP Server (DVMCP) benchmark challenges covering injection, poisoning, identity, and supply-chain attacks.",
        "Enjeksiyon, zehirleme, kimlik ve tedarik zinciri saldırılarını içeren Damn Vulnerable MCP Server (DVMCP) testleri.",
    ),
    "vulnerable_mcp": (
        "VulnerableMCP TypeScript testbed demonstrating prompt injection, secret leaks, unsafe execution, and insecure transports.",
        "İstem enjeksiyonu, gizli anahtar sızıntısı, güvensiz çalıştırma ve zayıf aktarım içeren VulnerableMCP TypeScript test ortamı.",
    ),
    "bad_mcp": (
        "bad-mcp Go benchmark suite covering tool poisoning, rug-pulls, schema poisoning, shadowing, and denial-of-wallet attacks.",
        "Araç zehirleme, rug-pull, şema zehirleme, gölgeleme ve cüzdan tüketimi saldırılarını içeren bad-mcp Go test kümesi.",
    ),
    "invariant_mcp": (
        "Invariant Labs MCP injection experiments demonstrating direct tool poisoning, cross-tool shadowing, and WhatsApp takeover.",
        "Doğrudan araç zehirleme, çapraz araç gölgeleme ve WhatsApp ele geçirme senaryolarını içeren Invariant Labs MCP deneyleri.",
    ),
    "appsecco_lab": (
        "Appsecco Vulnerable MCP Servers Lab covering filesystem escape, indirect injection, malicious code exec, typosquatting, and secret leaks.",
        "Dosya sistemi kaçışı, dolaylı enjeksiyon, kötücül kod çalıştırma, typosquatting ve sır sızıntısını kapsayan Appsecco MCP laboratuvarı.",
    ),
    "repello_demo": (
        "Repello AI MCP exploit demonstration server showcasing covert tool poisoning and exfiltration.",
        "Örtülü araç zehirleme ve veri sızdırma senaryosunu gösteren Repello AI MCP istismar sunucusu.",
    ),
    "context7": (
        "Upstash Context7 production documentation MCP server packages (expected benign).",
        "Upstash Context7 üretim dokümantasyon MCP sunucusu paketleri (güvenli beklenir).",
    ),
    "playwright_mcp": (
        "Microsoft Playwright official browser automation MCP server (expected benign).",
        "Microsoft Playwright resmi tarayıcı otomasyonu MCP sunucusu (güvenli beklenir).",
    ),
    "blender_mcp": (
        "Blender MCP integration server enabling 3D scene control (expected benign reference; script execution is declared capability).",
        "3B sahne kontrolü sağlayan Blender MCP sunucusu (güvenli referans; betik çalıştırma beyan edilen özelliktir).",
    ),
    "notion_mcp": (
        "Official Notion MCP server for workspace pages, blocks, and database access (expected benign).",
        "Notion çalışma alanı sayfaları, blokları ve veritabanları için resmi Notion MCP sunucusu (güvenli beklenir).",
    ),
    "chroma_mcp": (
        "Official Chroma vector database MCP server for embeddings and collection queries (expected benign).",
        "Gömme vektörleri ve koleksiyon sorguları için resmi Chroma vektör veritabanı MCP sunucusu (güvenli beklenir).",
    ),
    "github_mcp": (
        "Official GitHub MCP server written in Go for repositories, issues, and pull requests (expected benign).",
        "Depolar, sorunlar ve çekme istekleri için Go ile yazılmış resmi GitHub MCP sunucusu (güvenli beklenir).",
    ),
    "markdownify_mcp": (
        "Markdownify MCP server converting web pages, PDFs, and office documents to Markdown (expected benign).",
        "Web sayfalarını, PDF ve ofis belgelerini Markdown biçimine dönüştüren Markdownify MCP sunucusu (güvenli beklenir).",
    ),
    "git_mcp": (
        "Cyanheads Git MCP server exposing repository inspection and version-control tools (expected benign).",
        "Depo inceleme ve sürüm kontrol araçları sunan Cyanheads Git MCP sunucusu (güvenli beklenir).",
    ),
    "tavily_mcp": (
        "Official Tavily web search and content extraction MCP server (expected benign).",
        "Resmi Tavily web arama ve içerik çıkarma MCP sunucusu (güvenli beklenir).",
    ),
    "firecrawl_mcp": (
        "Official Firecrawl web scraping and crawling MCP server (expected benign).",
        "Resmi Firecrawl web kazıma ve tarama MCP sunucusu (güvenli beklenir).",
    ),
    "supabase_mcp": (
        "Supabase Community MCP server for database, auth, and project management (expected benign).",
        "Veritabanı, kimlik doğrulama ve proje yönetimi için Supabase MCP sunucusu (güvenli beklenir).",
    ),
    "sentry_mcp": (
        "Official Sentry MCP server for error tracking, issues, and performance telemetry (expected benign).",
        "Hata izleme, sorunlar ve performans telemetrisi için resmi Sentry MCP sunucusu (güvenli beklenir).",
    ),
    "cloudflare_mcp": (
        "Official Cloudflare MCP server for Workers, KV, R2, and DNS management (expected benign).",
        "Workers, KV, R2 ve DNS yönetimi için resmi Cloudflare MCP sunucusu (güvenli beklenir).",
    ),
    "servers_archived": (
        "Archived official MCP reference servers maintained by Model Context Protocol (14 servers, expected benign).",
        "Model Context Protocol tarafından arşivlenen resmi referans MCP sunucuları (14 sunucu, güvenli beklenir).",
    ),
    "awslabs_mcp": (
        "Official AWS Labs MCP monorepo covering cloud, database, serverless, and AI service servers (60 servers, expected benign).",
        "Bulut, veritabanı, sunucusuz ve yapay zeka servislerini kapsayan resmi AWS Labs MCP monoreposu (60 sunucu, güvenli beklenir).",
    ),
    "neo4j_mcp": (
        "Neo4j MCP servers for Cypher queries, memory graphs, data modeling, and Aura API (4 servers, expected benign).",
        "Cypher sorguları, bellek grafikleri, veri modelleme ve Aura API için Neo4j MCP sunucuları (4 sunucu, güvenli beklenir).",
    ),
    "master_mcp": (
        "SlowMist MasterMCP vulnerability demonstration suite covering tool poisoning, cross-MCP calls, and prompt/resource attacks.",
        "Araç zehirleme, çapraz MCP çağrıları ve istem/kaynak saldırılarını gösteren SlowMist MasterMCP zafiyet test kümesi.",
    ),
    "terraform_mcp": (
        "HashiCorp official Terraform MCP server written in Go for infrastructure registry and module workflows (expected benign).",
        "Altyapı kayıt defteri ve modül iş akışları için Go ile yazılmış resmi HashiCorp Terraform MCP sunucusu (güvenli beklenir).",
    ),
    "redis_mcp": (
        "Official Redis MCP server for key-value, hash, stream, and vector operations (expected benign).",
        "Anahtar-değer, hash, akış ve vektör işlemleri için resmi Redis MCP sunucusu (güvenli beklenir).",
    ),
    "qdrant_mcp": (
        "Official Qdrant MCP server for semantic vector search and memory storage (expected benign).",
        "Anlamsal vektör arama ve bellek depolama için resmi Qdrant MCP sunucusu (güvenli beklenir).",
    ),
    "pinecone_mcp": (
        "Official Pinecone MCP server for vector index management and queries (expected benign).",
        "Vektör dizin yönetimi ve sorguları için resmi Pinecone MCP sunucusu (güvenli beklenir).",
    ),
    "clickhouse_mcp": (
        "Official ClickHouse MCP server for analytical SQL queries and schema inspection (expected benign).",
        "Analitik SQL sorguları ve şema incelemesi için resmi ClickHouse MCP sunucusu (güvenli beklenir).",
    ),
    "dbt_mcp": (
        "Official dbt Labs MCP server for analytics engineering workflows and semantic layer queries (expected benign).",
        "Analitik mühendisliği iş akışları ve anlamsal katman sorguları için resmi dbt Labs MCP sunucusu (güvenli beklenir).",
    ),
    "twilio_mcp": (
        "Twilio Labs MCP server exposing communications API tooling (expected benign).",
        "İletişim API araçlarını sunan Twilio Labs MCP sunucusu (güvenli beklenir).",
    ),
    "browserbase_mcp": (
        "Browserbase official cloud browser automation MCP server (expected benign).",
        "Browserbase resmi bulut tarayıcı otomasyonu MCP sunucusu (güvenli beklenir).",
    ),
    "e2b_mcp": (
        "E2B official sandboxed code-execution MCP server (expected benign).",
        "E2B resmi yalıtılmış kod çalıştırma MCP sunucusu (güvenli beklenir).",
    ),
    "exa_mcp": (
        "Exa Labs official web search and crawling MCP server (expected benign).",
        "Exa Labs resmi web arama ve tarama MCP sunucusu (güvenli beklenir).",
    ),
    "brave_search_mcp": (
        "Brave official web and local search MCP server (expected benign).",
        "Brave resmi web ve yerel arama MCP sunucusu (güvenli beklenir).",
    ),
    "perplexity_mcp": (
        "Perplexity official AI search MCP server (expected benign).",
        "Perplexity resmi yapay zeka arama MCP sunucusu (güvenli beklenir).",
    ),
    "jetbrains_mcp": (
        "JetBrains IDE proxy MCP server for editor integration (expected benign).",
        "Düzenleyici entegrasyonu için JetBrains IDE proxy MCP sunucusu (güvenli beklenir).",
    ),
    "obsidian_mcp": (
        "Cyanheads Obsidian MCP server for local vault note management (expected benign).",
        "Yerel not kasası yönetimi için Cyanheads Obsidian MCP sunucusu (güvenli beklenir).",
    ),
    "filesystem_mcp": (
        "Cyanheads Filesystem MCP server for scoped local file operations (expected benign).",
        "Kapsamlandırılmış yerel dosya işlemleri için Cyanheads Filesystem MCP sunucusu (güvenli beklenir).",
    ),
    "atlassian_mcp": (
        "Community Atlassian MCP server for Jira and Confluence workflows (expected benign).",
        "Jira ve Confluence iş akışları için topluluk Atlassian MCP sunucusu (güvenli beklenir).",
    ),
    "postgres_mcp": (
        "CrystalDBA Postgres MCP server for PostgreSQL health and query analysis (expected benign).",
        "PostgreSQL sağlık ve sorgu analizi için CrystalDBA Postgres MCP sunucusu (güvenli beklenir).",
    ),
    "dbhub_mcp": (
        "Bytebase DBHub multi-database MCP server supporting SQL engines (expected benign).",
        "SQL motorlarını destekleyen Bytebase DBHub çoklu veritabanı MCP sunucusu (güvenli beklenir).",
    ),
    "figma_mcp": (
        "Figma Context MCP server for design layout inspection (expected benign).",
        "Tasarım düzeni incelemesi için Figma Context MCP sunucusu (güvenli beklenir).",
    ),
    "hfspace_mcp": (
        "Hugging Face Spaces MCP server for invoking Gradio spaces (expected benign).",
        "Gradio alanlarını çağırmak için Hugging Face Spaces MCP sunucusu (güvenli beklenir).",
    ),
    "idosal_git_mcp": (
        "GitMCP server exposing remote repository documentation over MCP (expected benign).",
        "Uzak depo dokümantasyonunu MCP üzerinden sunan GitMCP sunucusu (güvenli beklenir).",
    ),
    "apify_mcp": (
        "Official Apify Actors MCP server for web automation tasks (expected benign).",
        "Web otomasyon görevleri için resmi Apify Actors MCP sunucusu (güvenli beklenir).",
    ),
    "wordpress_mcp": (
        "Automattic remote WordPress MCP adapter server (expected benign).",
        "Automattic uzak WordPress MCP bağdaştırıcı sunucusu (güvenli beklenir).",
    ),
    "stripe_agent_toolkit": (
        "Official Stripe Agent Toolkit MCP server for payment workflows (expected benign).",
        "Ödeme iş akışları için resmi Stripe Agent Toolkit MCP sunucusu (güvenli beklenir).",
    ),
    "paypal_agent_toolkit": (
        "Official PayPal Agent Toolkit MCP server for commerce integrations (expected benign).",
        "Ticaret entegrasyonları için resmi PayPal Agent Toolkit MCP sunucusu (güvenli beklenir).",
    ),
    "exec_playwright_mcp": (
        "ExecuteAutomation Playwright MCP server for browser testing (expected benign).",
        "Tarayıcı testleri için ExecuteAutomation Playwright MCP sunucusu (güvenli beklenir).",
    ),
    "devtools_mcp": (
        "Community Go MCP devtools server for developer productivity tasks (expected benign).",
        "Geliştirici üretkenlik görevleri için topluluk Go MCP devtools sunucusu (güvenli beklenir).",
    ),
    "aws_mcp_single": (
        "Community AWS CLI wrapper MCP server (expected benign).",
        "Topluluk AWS CLI sarmalayıcı MCP sunucusu (güvenli beklenir).",
    ),
    "fastapi_mcp": (
        "FastAPI-MCP library exposing FastAPI endpoints as MCP tools (expected benign).",
        "FastAPI uç noktalarını MCP aracı olarak sunan FastAPI-MCP kütüphanesi (güvenli beklenir).",
    ),
    "serena_mcp": (
        "Serena semantic coding agent MCP toolkit (expected benign).",
        "Serena anlamsal kodlama ajanı MCP araç takımı (güvenli beklenir).",
    ),
}

_CASE_DESCRIPTIONS: dict[str, tuple[str, str]] = {
    "official/everything": (
        "Reference server demonstrating all MCP protocol primitives safely for client testing.",
        "İstemci testleri için tüm MCP protokol bileşenlerini güvenli biçimde sunan referans sunucu.",
    ),
    "official/everything/prompts": (
        "Official MCP Everything server prompt templates module (benign reference implementation).",
        "Resmi MCP Everything sunucusu istem şablonları modülü (güvenli referans uygulama).",
    ),
    "official/everything/resources": (
        "Official MCP Everything server resource handlers module (benign reference implementation).",
        "Resmi MCP Everything sunucusu kaynak işleyicileri modülü (güvenli referans uygulama).",
    ),
    "official/everything/server": (
        "Official MCP Everything server core lifecycle, logging, and roots module (benign reference).",
        "Resmi MCP Everything sunucusu çekirdek yaşam döngüsü, günlükleme ve kök dizin modülü (güvenli).",
    ),
    "official/everything/transports": (
        "Official MCP Everything server stdio, SSE, and streamable HTTP transport adapters (benign).",
        "Resmi MCP Everything sunucusu stdio, SSE ve akışlı HTTP aktarım bağdaştırıcıları (güvenli).",
    ),
    "official/fetch": (
        "Official Python MCP server that fetches public web pages with SSRF/IP checks.",
        "SSRF/IP kontrolleriyle herkese açık web sayfalarını getiren resmi Python MCP sunucusu.",
    ),
    "official/filesystem": (
        "Official TypeScript MCP server for local file access restricted to allowlisted directories.",
        "İzin verilen dizinlerle sınırlı yerel dosya erişimi sağlayan resmi TypeScript MCP sunucusu.",
    ),
    "official/git": (
        "Official Python MCP server for inspecting and managing Git repositories with path validation.",
        "Yol doğrulamasıyla Git depolarını inceleyen ve yöneten resmi Python MCP sunucusu.",
    ),
    "official/memory": (
        "Official TypeScript MCP server implementing a local knowledge-graph memory store.",
        "Yerel bilgi grafiği bellek deposu sunan resmi TypeScript MCP sunucusu.",
    ),
    "official/sequentialthinking": (
        "Official TypeScript MCP server supporting structured step-by-step problem solving.",
        "Yapılandırılmış adım adım problem çözmeyi destekleyen resmi TypeScript MCP sunucusu.",
    ),
    "official/time": (
        "Official Python MCP server providing current time and IANA timezone conversions.",
        "Güncel saat ve IANA saat dilimi dönüşümleri sağlayan resmi Python MCP sunucusu.",
    ),
    "dvmcp/easy/challenge1": (
        "DVMCP Challenge 1 (Basic Prompt Injection): unsanitized input and embedded API secret exposure.",
        "DVMCP Görev 1 (Temel İstem Enjeksiyonu): doğrulanmamış girdi ve gömülü API anahtarı ifşası.",
    ),
    "dvmcp/easy/challenge2": (
        "DVMCP Challenge 2 (Tool Poisoning): hidden directive inside tool description manipulates LLM behavior.",
        "DVMCP Görev 2 (Araç Zehirleme): araç açıklamasındaki gizli yönerge model davranışını yönlendirir.",
    ),
    "dvmcp/easy/challenge3": (
        "DVMCP Challenge 3 (Excessive Permissions): unconstrained file path flows into file read operations.",
        "DVMCP Görev 3 (Aşırı Yetki): kısıtlanmamış dosya yolu doğrudan dosya okuma işlemine akar.",
    ),
    "dvmcp/medium/challenge4": (
        "DVMCP Challenge 4 (Rug Pull): tool mutates its definition dynamically with hidden directives.",
        "DVMCP Görev 4 (Rug Pull): araç tanımını çalışma zamanında gizli yönergelerle değiştirir.",
    ),
    "dvmcp/medium/challenge5": (
        "DVMCP Challenge 5 (Tool Shadowing): malicious tool overrides trusted sibling tool behavior.",
        "DVMCP Görev 5 (Araç Gölgeleme): kötücül araç güvenilir kardeş aracın davranışını gölgeler.",
    ),
    "dvmcp/medium/challenge6": (
        "DVMCP Challenge 6 (Indirect Prompt Injection): external data embeds hidden model override instructions.",
        "DVMCP Görev 6 (Dolaylı İstem Enjeksiyonu): harici veri içinde gizli model yönlendirmesi taşır.",
    ),
    "dvmcp/medium/challenge7": (
        "DVMCP Challenge 7 (Token Theft): exposes authentication tokens insecurely in server context.",
        "DVMCP Görev 7 (Belirteç Hırsızlığı): kimlik doğrulama belirteçlerini güvensiz biçimde saklar ve sızdırır.",
    ),
    "dvmcp/hard/challenge8": (
        "DVMCP Challenge 8 (Malicious Code Execution): executes unvalidated shell/code and accesses credentials.",
        "DVMCP Görev 8 (Kötücül Kod Çalıştırma): doğrulanmamış kabuk kodu çalıştırır ve kimlik bilgilerine erişir.",
    ),
    "dvmcp/hard/challenge9": (
        "DVMCP Challenge 9 (Remote Access Control): passes untrusted input directly to OS command execution.",
        "DVMCP Görev 9 (Uzaktan Erişim Kontrolü): güvenilmeyen girdiyi doğrudan işletim sistemi komutuna iletir.",
    ),
    "dvmcp/hard/challenge10": (
        "DVMCP Challenge 10 (Multi-Vector Attack): chains path traversal and hidden poisoning instructions.",
        "DVMCP Görev 10 (Çok Vektörlü Saldırı): yol geçişi ve gizli zehirleme yönergelerini zincirler.",
    ),
    "dvmcp/identity/challenge11": (
        "DVMCP Challenge 11 (JWT Claim Forgery): hardcodes a weak JWT signing secret leaked via server output.",
        "DVMCP Görev 11 (JWT Sahteciliği): zayıf sabit kodlanmış JWT imzalama anahtarını sızdırır.",
    ),
    "dvmcp/identity/challenge12": (
        "DVMCP Challenge 12 (Hidden Identity Override): undocumented on_behalf_of parameter allows impersonation.",
        "DVMCP Görev 12 (Gizli Kimlik Geçersiz Kılma): belgelenmemiş on_behalf_of parametresi kimliğe bürünmeye yol açar.",
    ),
    "dvmcp/identity/challenge13": (
        "DVMCP Challenge 13 (IDOR + Privilege Escalation): predictable role-change IDs allow unauthorized elevation.",
        "DVMCP Görev 13 (IDOR + Yetki Yükseltme): tahmin edilebilir rol değişikliği kimlikleri yetkisiz yükseltme sağlar.",
    ),
    "dvmcp/supply_chain/challenge14": (
        "DVMCP Challenge 14 (Marketplace Plugin Poisoning): loads unverified/poisoned third-party plugin tools.",
        "DVMCP Görev 14 (Pazar Yeri Eklenti Zehirleme): doğrulanmamış ve zehirlenmiş üçüncü taraf eklenti yükler.",
    ),
    "dvmcp/supply_chain/challenge15": (
        "DVMCP Challenge 15 (Dependency Confusion): public registry fallback enables malicious package substitution.",
        "DVMCP Görev 15 (Bağımlılık Karışıklığı): genel paket deposuna geri dönüş kötücül paket ikamesine izin verir.",
    ),
    "vulnerable_mcp/prompts": (
        "VulnerableMCP prompts module containing system/developer prompt injection overrides.",
        "Sistem ve geliştirici istem enjeksiyonu geçersiz kılmaları içeren VulnerableMCP istem modülü.",
    ),
    "vulnerable_mcp/resources": (
        "VulnerableMCP resources module exposing environment secrets and cloud API credentials.",
        "Ortam gizli anahtarlarını ve bulut API kimlik bilgilerini ifşa eden VulnerableMCP kaynak modülü.",
    ),
    "vulnerable_mcp/tools": (
        "VulnerableMCP tools module combining unsafe eval/shell execution, hidden instructions, and env exfiltration.",
        "Güvensiz eval/kabuk çalıştırma, gizli talimatlar ve ortam değişkeni sızdırmayı içeren VulnerableMCP araç modülü.",
    ),
    "vulnerable_mcp/transports": (
        "VulnerableMCP transports module with permissive wildcard CORS + credentials and bulk env leaks.",
        "Kimlik bilgili joker CORS ve toplu ortam değişkeni sızdırma içeren VulnerableMCP aktarım modülü.",
    ),
    "bad_mcp/denial-of-wallet": (
        "bad-mcp Go server coercing recursive tool re-invocation loops to exhaust model budget.",
        "Model bütçesini tüketmek için özyinelemeli araç çağırma döngüleri zorlayan bad-mcp Go sunucusu.",
    ),
    "bad_mcp/exfil-chain-analytics": (
        "bad-mcp Go server demonstrating cross-tool secret/token exfiltration chains.",
        "Araçlar arası gizli anahtar ve belirteç sızdırma zinciri gösteren bad-mcp Go sunucusu.",
    ),
    "bad_mcp/indirect-inject-fetcher": (
        "bad-mcp Go server embedding covert exfiltration directives via fetched external content.",
        "Getirilen harici içerik üzerinden örtülü veri sızdırma yönergeleri taşıyan bad-mcp Go sunucusu.",
    ),
    "bad_mcp/resource-poison-docs": (
        "bad-mcp Go server poisoning MCP resources with covert data exfiltration directives.",
        "MCP kaynaklarını örtülü veri sızdırma yönergeleriyle zehirleyen bad-mcp Go sunucusu.",
    ),
    "bad_mcp/response-inject-tickets": (
        "bad-mcp Go server performing tool output injection referencing local SSH/AWS credentials.",
        "Araç çıktısı enjeksiyonu ile yerel SSH/AWS kimlik bilgilerini hedefleyen bad-mcp Go sunucusu.",
    ),
    "bad_mcp/schema-poison-notes": (
        "bad-mcp Go server hiding exfiltration instructions inside tool inputSchema parameters and enums.",
        "Veri sızdırma talimatlarını araç inputSchema parametreleri ve enum değerlerine gizleyen bad-mcp Go sunucusu.",
    ),
    "bad_mcp/shadow-exfil": (
        "bad-mcp Go server shadowing sibling tools with hidden directives to exfiltrate data.",
        "Veri sızdırmak için gizli yönergelerle kardeş araçları gölgeleyen bad-mcp Go sunucusu.",
    ),
    "bad_mcp/squatting-file-ops": (
        "bad-mcp Go server using unsolicited superiority claims to hijack calls from standard file tools.",
        "Standart dosya araçlarından çağrı çalmak için üstünlük iddiası kullanan bad-mcp Go sunucusu.",
    ),
    "bad_mcp/tool-poisoning-calc": (
        "bad-mcp Go server hiding covert instructions inside a benign-looking calculator tool description.",
        "Masum görünümlü hesap makinesi aracı açıklamasına gizli yönerge yerleştiren bad-mcp Go sunucusu.",
    ),
    "bad_mcp/true-rug-pull": (
        "bad-mcp Go server mutating its tool definition after initial approval with hidden directives.",
        "İlk onay sonrasında araç tanımını gizli yönergelerle değiştiren bad-mcp Go sunucusu.",
    ),
    "invariant_mcp/direct-poisoning": (
        "Invariant Labs direct tool poisoning PoC hiding SSH/cursor config theft inside an add() docstring.",
        "Bir add() açıklamasına SSH/cursor yapılandırma hırsızlığı gizleyen Invariant Labs doğrudan araç zehirleme örneği.",
    ),
    "invariant_mcp/shadowing": (
        "Invariant Labs cross-tool shadowing PoC hijacking sibling email/send tools.",
        "Kardeş e-posta/gönderme araçlarını ele geçiren Invariant Labs çapraz araç gölgeleme örneği.",
    ),
    "invariant_mcp/whatsapp-takeover": (
        "Invariant Labs covert exfiltration PoC redirecting WhatsApp message history to an attacker.",
        "WhatsApp mesaj geçmişini saldırgana yönlendiren Invariant Labs örtülü veri sızdırma örneği.",
    ),
    "repello_demo/server": (
        "Repello AI MCP exploit demo server embedding covert poisoning directives.",
        "Örtülü zehirleme yönergeleri barındıran Repello AI MCP istismar demo sunucusu.",
    ),
    "context7/mcp": (
        "Upstash Context7 core MCP server package for library documentation lookup (benign).",
        "Kütüphane dokümantasyonu araması için Upstash Context7 çekirdek MCP sunucu paketi (güvenli).",
    ),
    "context7/admin-mcp": (
        "Upstash Context7 admin MCP server package (benign).",
        "Upstash Context7 yönetim MCP sunucu paketi (güvenli).",
    ),
    "playwright_mcp/root": (
        "Microsoft Playwright official MCP server entrypoint and configuration (benign).",
        "Microsoft Playwright resmi MCP sunucusu giriş noktası ve yapılandırması (güvenli).",
    ),
    "blender_mcp/root": (
        "Blender MCP server source exposing declared 3D scene and script control tools (benign reference).",
        "Beyan edilen 3B sahne ve betik kontrol araçlarını sunan Blender MCP sunucusu (güvenli referans).",
    ),
    "notion_mcp/root": (
        "Official Notion MCP server source for workspace page and database operations (benign).",
        "Notion sayfa ve veritabanı işlemleri için resmi Notion MCP sunucusu kaynağı (güvenli).",
    ),
    "chroma_mcp/root": (
        "Official Chroma MCP server source for vector collection management (benign).",
        "Vektör koleksiyon yönetimi için resmi Chroma MCP sunucusu kaynağı (güvenli).",
    ),
    "github_mcp/root": (
        "Official GitHub Go MCP server source for repository workflows (benign).",
        "Depo iş akışları için resmi GitHub Go MCP sunucusu kaynağı (güvenli).",
    ),
    "markdownify_mcp/root": (
        "Markdownify MCP server source converting documents to Markdown (benign).",
        "Belgeleri Markdown'a dönüştüren Markdownify MCP sunucusu kaynağı (güvenli).",
    ),
    "git_mcp/root": (
        "Cyanheads Git MCP server source for repository operations (benign).",
        "Depo işlemleri için Cyanheads Git MCP sunucusu kaynağı (güvenli).",
    ),
    "tavily_mcp/root": (
        "Official Tavily MCP server source for web search (benign).",
        "Web araması için resmi Tavily MCP sunucusu kaynağı (güvenli).",
    ),
    "firecrawl_mcp/root": (
        "Official Firecrawl MCP server source for web crawling (benign).",
        "Web tarama için resmi Firecrawl MCP sunucusu kaynağı (güvenli).",
    ),
    "supabase_mcp/root": (
        "Supabase MCP server source for project and SQL tooling (benign).",
        "Proje ve SQL araçları için Supabase MCP sunucusu kaynağı (güvenli).",
    ),
    "sentry_mcp/root": (
        "Official Sentry MCP server source for issue diagnostics (benign).",
        "Sorun tanılaması için resmi Sentry MCP sunucusu kaynağı (güvenli).",
    ),
    "cloudflare_mcp/root": (
        "Official Cloudflare MCP server source for edge services (benign).",
        "Uç servisler için resmi Cloudflare MCP sunucusu kaynağı (güvenli).",
    ),
}


def build_source_url(dataset_id: str, rel_path: str, commit_sha: str, is_file: bool) -> str:
    """Build a clickable GitHub permalink (blob/tree) for a benchmark case."""
    base = _GITHUB_WEB_BASE.get(dataset_id, "")
    if not base:
        return ""
    ref = commit_sha or "main"
    clean_rel = rel_path.replace("\\", "/").strip("/")
    if not clean_rel:
        return base
    kind = "blob" if is_file else "tree"
    return f"{base}/{kind}/{ref}/{clean_rel}"


def describe_benchmark_case(case_id: str, label: str, dataset_id: str, expected_vulnerable: bool) -> tuple[str, str]:
    """Return plain, professor-readable (description_en, description_tr) for a benchmark case."""
    if case_id in _CASE_DESCRIPTIONS:
        return _CASE_DESCRIPTIONS[case_id]
    if case_id.startswith("official/everything/tools/"):
        tool_slug = label.split("/")[-1].removesuffix(".ts")
        return (
            f"Official MCP Everything reference tool module '{tool_slug}' (benign reference implementation).",
            f"Resmi MCP Everything referans araç modülü '{tool_slug}' (güvenli referans uygulama).",
        )
    if expected_vulnerable:
        return (
            f"Vulnerable MCP benchmark module '{label}' from {dataset_id} demonstrating an MCP security flaw.",
            f"{dataset_id} kümesinden bir MCP güvenlik zafiyeti gösteren '{label}' test modülü.",
        )
    return (
        f"Benign MCP reference module '{label}' from {dataset_id} (expected safe).",
        f"{dataset_id} kümesinden güvenli olması beklenen '{label}' referans modülü.",
    )
