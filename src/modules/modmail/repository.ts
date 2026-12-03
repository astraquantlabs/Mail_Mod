import { db } from "../../database/connection";
import { ensureGuild } from "../../database/repositories/guild-settings";
export type Ticket={id:number;guild_id:string;user_id:string;channel_id:string|null;status:string;category:string;claimed_by:string|null};
export function findOpenTicket(guildId:string,userId:string):Ticket|null{return db.query("SELECT * FROM modmail_tickets WHERE guild_id=? AND user_id=? AND status='open' ORDER BY id DESC LIMIT 1").get(guildId,userId) as Ticket|null;}
export function findTicketByChannel(channelId:string):Ticket|null{return db.query("SELECT * FROM modmail_tickets WHERE channel_id=? AND status='open' ORDER BY id DESC LIMIT 1").get(channelId) as Ticket|null;}
export function createTicket(guildId:string,userId:string,channelId:string):number{
 ensureGuild(guildId);const result=db.query("INSERT INTO modmail_tickets(guild_id,user_id,channel_id) VALUES (?,?,?)").run(guildId,userId,channelId);return Number(result.lastInsertRowid);
}
export function storeTicketMessage(ticketId:number,authorId:string,direction:"inbound"|"outbound"|"note",content:string):void{
 db.query("INSERT INTO modmail_messages(ticket_id,author_id,direction,content) VALUES (?,?,?,?)").run(ticketId,authorId,direction,content.slice(0,4000));
}
export function setTicketClaim(ticketId:number,staffId:string):void{db.query("UPDATE modmail_tickets SET claimed_by=? WHERE id=? AND status='open'").run(staffId,ticketId);}
export function closeTicket(ticketId:number):void{db.query("UPDATE modmail_tickets SET status='closed',closed_at=CURRENT_TIMESTAMP WHERE id=? AND status='open'").run(ticketId);}
export function ticketTranscript(ticketId:number):Array<{author_id:string;direction:string;content:string;created_at:string}>{
 return db.query("SELECT author_id,direction,content,created_at FROM modmail_messages WHERE ticket_id=? ORDER BY id ASC").all(ticketId) as Array<{author_id:string;direction:string;content:string;created_at:string}>;
}
