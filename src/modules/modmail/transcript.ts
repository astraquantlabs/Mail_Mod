export type TranscriptRow={author_id:string;direction:string;content:string;created_at:string};
function escapeHtml(value:string):string{
 return value.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
}
export function buildHtmlTranscript(ticketId:number,rows:readonly TranscriptRow[]):string{
 const body=rows.map(row=>"<article><header>"+escapeHtml(row.direction)+" · "+escapeHtml(row.author_id)+" · "+escapeHtml(row.created_at)+"</header><pre>"+escapeHtml(row.content)+"</pre></article>").join("\n");
 return "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>Ticket "+ticketId+" transcript</title><style>body{font:15px system-ui,sans-serif;max-width:900px;margin:2rem auto;padding:0 1rem;background:#111827;color:#e5e7eb}article{background:#1f2937;border-radius:10px;padding:1rem;margin:1rem 0}header{color:#93c5fd;font-size:.85rem}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit}</style></head><body><h1>Modmail ticket #"+ticketId+"</h1>"+(body||"<p>No messages stored.</p>")+"</body></html>";
}
