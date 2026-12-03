import { db } from "../../database/connection";
import { ensureGuild } from "../../database/repositories/guild-settings";
export type Ticket={id:number;guild_id:string;user_id:string;channel_id:string|null;status:string;category:string;claimed_by:string|null;priority:number};
export function findOpenTicket(guildId:string,userId:string):Ticket|null{return db.query("SELECT * FROM modmail_tickets WHERE guild_id=? AND user_id=? AND status='open' ORDER BY id DESC LIMIT 1").get(guildId,userId) as Ticket|null;}
export function findTicketByChannel(channelId:string):Ticket|null{return db.query("SELECT * FROM modmail_tickets WHERE channel_id=? ORDER BY id DESC LIMIT 1").get(channelId) as Ticket|null;}
export function createTicket(guildId:string,userId:string,channelId:string):number{ensureGuild(guildId);const result=db.query("INSERT INTO modmail_tickets(guild_id,user_id,channel_id,last_activity_at) VALUES (?,?,?,CURRENT_TIMESTAMP)").run(guildId,userId,channelId);return Number(result.lastInsertRowid);}
export function storeTicketMessage(ticketId:number,authorId:string,direction:"inbound"|"outbound"|"note",content:string):void{db.transaction(()=>{db.query("INSERT INTO modmail_messages(ticket_id,author_id,direction,content) VALUES (?,?,?,?)").run(ticketId,authorId,direction,content.slice(0,4000));db.query("UPDATE modmail_tickets SET last_activity_at=CURRENT_TIMESTAMP,inactivity_warned_at=NULL WHERE id=? AND status='open'").run(ticketId);})();}
export function setTicketClaim(ticketId:number,staffId:string):void{db.query("UPDATE modmail_tickets SET claimed_by=? WHERE id=? AND status='open'").run(staffId,ticketId);}
export function closeTicket(ticketId:number):void{db.query("UPDATE modmail_tickets SET status='closed',closed_at=CURRENT_TIMESTAMP WHERE id=? AND status='open'").run(ticketId);}
export function reopenTicket(ticketId:number):void{db.query("UPDATE modmail_tickets SET status='open',closed_at=NULL,last_activity_at=CURRENT_TIMESTAMP,inactivity_warned_at=NULL WHERE id=? AND status='closed'").run(ticketId);}
export function setTicketPriority(ticketId:number,priority:number):void{db.query("UPDATE modmail_tickets SET priority=? WHERE id=? AND status='open'").run(Math.max(0,Math.min(2,priority)),ticketId);}
export function ticketTranscript(ticketId:number):Array<{author_id:string;direction:string;content:string;created_at:string}>{return db.query("SELECT author_id,direction,content,created_at FROM modmail_messages WHERE ticket_id=? ORDER BY id ASC").all(ticketId) as Array<{author_id:string;direction:string;content:string;created_at:string}>;}
export function blockModmailUser(guildId:string,userId:string,createdBy:string,reason:string):void{ensureGuild(guildId);db.query("INSERT INTO modmail_blocks(guild_id,user_id,created_by,reason) VALUES (?,?,?,?) ON CONFLICT(guild_id,user_id) DO UPDATE SET created_by=excluded.created_by,reason=excluded.reason,created_at=CURRENT_TIMESTAMP").run(guildId,userId,createdBy,reason.slice(0,500));}
export function unblockModmailUser(guildId:string,userId:string):void{db.query("DELETE FROM modmail_blocks WHERE guild_id=? AND user_id=?").run(guildId,userId);}
export function isModmailBlocked(guildId:string,userId:string):boolean{return Boolean(db.query("SELECT 1 FROM modmail_blocks WHERE guild_id=? AND user_id=?").get(guildId,userId));}
export function searchTickets(guildId:string,userId:string,limit=10):Array<{id:number;status:string;priority:number;created_at:string}>{return db.query("SELECT id,status,priority,created_at FROM modmail_tickets WHERE guild_id=? AND user_id=? ORDER BY id DESC LIMIT ?").all(guildId,userId,Math.min(20,Math.max(1,limit))) as Array<{id:number;status:string;priority:number;created_at:string}>;}

export type InactiveTicket={id:number;guild_id:string;user_id:string;last_activity_at:string;inactivity_warned_at:string|null};
export function listTicketsForInactivityReview(limit=100):InactiveTicket[]{return db.query("SELECT id,guild_id,user_id,last_activity_at,inactivity_warned_at FROM modmail_tickets WHERE status='open' AND last_activity_at<=datetime('now','-3 days') ORDER BY last_activity_at ASC LIMIT ?").all(Math.min(500,Math.max(1,limit))) as InactiveTicket[];}
export function markTicketInactivityWarned(ticketId:number):void{db.query("UPDATE modmail_tickets SET inactivity_warned_at=CURRENT_TIMESTAMP WHERE id=? AND status='open' AND inactivity_warned_at IS NULL").run(ticketId);}

export function setTicketCategory(ticketId:number,category:string):void{db.query("UPDATE modmail_tickets SET category=? WHERE id=? AND status='open'").run(category,ticketId);}

export function saveModmailSnippet(guildId:string,name:string,content:string,createdBy:string):void{
 ensureGuild(guildId);
 db.query("INSERT INTO modmail_snippets(guild_id,name,content,created_by) VALUES (?,?,?,?) ON CONFLICT(guild_id,name) DO UPDATE SET content=excluded.content,created_by=excluded.created_by,created_at=CURRENT_TIMESTAMP").run(guildId,name,content.slice(0,1000),createdBy);
}
export function getModmailSnippet(guildId:string,name:string):string|null{
 const row=db.query<{content:string},[string,string]>("SELECT content FROM modmail_snippets WHERE guild_id=? AND name=?").get(guildId,name);
 return row?.content??null;
}
export function listModmailSnippets(guildId:string):string[]{
 return db.query<{name:string},[string]>("SELECT name FROM modmail_snippets WHERE guild_id=? ORDER BY name LIMIT 50").all(guildId).map(row=>row.name);
}
export function deleteModmailSnippet(guildId:string,name:string):boolean{
 return db.query("DELETE FROM modmail_snippets WHERE guild_id=? AND name=?").run(guildId,name).changes>0;
}

export type ModmailFeedbackTicket={id:number;guild_id:string;user_id:string;status:string};
export function getModmailTicketById(ticketId:number):ModmailFeedbackTicket|null{
 return db.query<ModmailFeedbackTicket,[number]>("SELECT id,guild_id,user_id,status FROM modmail_tickets WHERE id=?").get(ticketId)??null;
}
export function saveModmailFeedback(ticketId:number,guildId:string,userId:string,rating:number):void{
 if(!Number.isInteger(rating)||rating<1||rating>5)throw new Error("Feedback rating must be between 1 and 5.");
 db.query("INSERT INTO modmail_feedback(ticket_id,guild_id,user_id,rating) VALUES (?,?,?,?) ON CONFLICT(ticket_id) DO UPDATE SET rating=excluded.rating,created_at=CURRENT_TIMESTAMP WHERE user_id=excluded.user_id").run(ticketId,guildId,userId,rating);
}

export type ExpiredModmailTicket={id:number;guild_id:string;channel_id:string;retention_days:number};
export function listExpiredClosedTickets(limit=100):ExpiredModmailTicket[]{
 return db.query("SELECT t.id,t.guild_id,t.channel_id,s.modmail_retention_days AS retention_days FROM modmail_tickets t JOIN guild_settings s ON s.guild_id=t.guild_id WHERE t.status='closed' AND t.closed_at IS NOT NULL AND t.closed_at<=datetime('now','-'||s.modmail_retention_days||' days') ORDER BY t.closed_at ASC LIMIT ?").all(Math.min(500,Math.max(1,limit))) as ExpiredModmailTicket[];
}
export function deleteExpiredTicketRecord(ticketId:number):boolean{
 return db.query("DELETE FROM modmail_tickets WHERE id=? AND status='closed'").run(ticketId).changes>0;
}
