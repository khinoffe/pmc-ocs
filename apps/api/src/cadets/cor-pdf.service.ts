import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import PDFDocument from "pdfkit";
import sharp from "sharp";

type CorSubject = { code: string; title: string; units: number };
export type CorPdfData = {
  certificateNo: string; verificationCode: string; cadetNumber: string; username: string;
  age: number; rank: string; unit: string; position: string; programCode: string;
  courseCode: string; phaseCode: string; phaseName: string; batchName?: string | null;
  admittedAt: Date; issuedAt: Date; totalUnits: number; subjects: CorSubject[];
};

const CODE39: Record<string,string> = {
  "0":"nnnwwnwnn","1":"wnnwnnnnw","2":"nnwwnnnnw","3":"wnwwnnnnn","4":"nnnwwnnnw",
  "5":"wnnwwnnnn","6":"nnwwwnnnn","7":"nnnwnnwnw","8":"wnnwnnwnn","9":"nnwwnnwnn",
  "A":"wnnnnwnnw","B":"nnwnnwnnw","C":"wnwnnwnnn","D":"nnnnwwnnw","E":"wnnnwwnnn",
  "F":"nnwnwwnnn","G":"nnnnnwwnw","H":"wnnnnwwnn","I":"nnwnnwwnn","J":"nnnnwwwnn",
  "K":"wnnnnnnww","L":"nnwnnnnww","M":"wnwnnnnwn","N":"nnnnwnnww","O":"wnnnwnnwn",
  "P":"nnwnwnnwn","Q":"nnnnnnwww","R":"wnnnnnwwn","S":"nnwnnnwwn","T":"nnnnwnwwn",
  "U":"wwnnnnnnw","V":"nwwnnnnnw","W":"wwwnnnnnn","X":"nwnnwnnnw","Y":"wwnnwnnnn",
  "Z":"nwwnwnnnn","-":"nwnnnnwnw","*":"nwnnwnwnn"
};

@Injectable()
export class CorPdfService {
  private async logo(url: string): Promise<Buffer> {
    let response: Response;
    try {
      response = await fetch(url);
    } catch {
      throw new ServiceUnavailableException("Unable to load a required PMC OCS logo for the COR PDF: " + url);
    }
    if (!response.ok) {
      throw new ServiceUnavailableException("A required PMC OCS logo could not be loaded for the COR PDF: " + url);
    }
    try {
      return await sharp(Buffer.from(await response.arrayBuffer())).png().toBuffer();
    } catch {
      throw new ServiceUnavailableException("A required PMC OCS logo could not be processed for the COR PDF: " + url);
    }
  }

  async generate(data: CorPdfData): Promise<Buffer> {
    const base = (process.env.WEB_URL ?? process.env.APP_URL ?? "").replace(/\/$/, "");
    if (!base) throw new ServiceUnavailableException("Set WEB_URL or APP_URL to generate the branded COR PDF.");
    const [ocs, pmc] = await Promise.all([
      this.logo(base + "/assets/ocs-crest.webp"), this.logo(base + "/assets/pmc-seal.webp"),
    ]);
    const doc = new PDFDocument({ size: "A4", margins: { top: 42, bottom: 42, left: 46, right: 46 }, info: { Title: "PMC OCS Certificate of Registration", Author: "PMC Officer Candidate School" } });
    const chunks: Buffer[] = [];
    const finished = new Promise<Buffer>((resolve, reject) => {
      doc.on("data", chunk => chunks.push(Buffer.from(chunk)));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", reject);
    });
    const maroon = "#65121d", gold = "#a88743", ink = "#29231f", muted = "#756b60";
    const pageWidth = doc.page.width - 92;
    doc.image(ocs, 46, 34, { fit: [68, 68] });
    doc.image(pmc, doc.page.width - 114, 34, { fit: [68, 68] });
    doc.fillColor(gold).font("Helvetica-Bold").fontSize(8).text("PHILIPPINE MARINE CORPS  ·  ROLEPLAY ACADEMY", 120, 38, { width: pageWidth - 148, align: "center" });
    doc.fillColor(maroon).font("Helvetica-Bold").fontSize(17).text("OFFICER CANDIDATE SCHOOL", 120, 53, { width: pageWidth - 148, align: "center" });
    doc.fontSize(13).text("CERTIFICATE OF REGISTRATION", 120, 76, { width: pageWidth - 148, align: "center" });
    doc.fillColor(ink).font("Helvetica").fontSize(7).text("OFFICIAL CADET ENROLLMENT RECORD", 120, 96, { width: pageWidth - 148, align: "center" });
    doc.moveTo(46, 116).lineTo(doc.page.width - 46, 116).lineWidth(2).stroke(gold);
    doc.fillColor(ink).fontSize(8).text("CERTIFICATE NO.  " + data.certificateNo, 46, 128);
    doc.text("ISSUED  " + data.issuedAt.toLocaleDateString("en-PH"), doc.page.width - 190, 128, { width: 144, align: "right" });
    let y = 157;
    const section = (title: string) => { doc.fillColor(maroon).font("Helvetica-Bold").fontSize(9).text(title, 46, y); y += 17; doc.moveTo(46,y).lineTo(doc.page.width-46,y).lineWidth(.7).stroke(gold); y += 12; };
    const field = (label: string, value: string, x: number, yy: number, width = 160) => {
      doc.fillColor(muted).font("Helvetica").fontSize(7).text(label.toUpperCase(), x, yy, { width });
      doc.fillColor(ink).font("Helvetica-Bold").fontSize(9).text(value || "—", x, yy+11, { width });
    };
    section("CADET INFORMATION");
    field("Cadet ID",data.cadetNumber,46,y); field("Roblox Username",data.username,225,y); field("Age",String(data.age),405,y,100);
    y+=40; field("Rank",data.rank,46,y); field("Unit / Division",data.unit,225,y); field("Position",data.position,405,y,100); y+=42;
    section("ACADEMIC REGISTRATION");
    field("Program",data.programCode,46,y); field("Course",data.courseCode,225,y); field("Training Phase",data.phaseCode+" · "+data.phaseName,405,y,120);
    y+=40; field("Cadet Batch",data.batchName || "Not assigned",46,y); field("Date Enrolled",data.admittedAt.toLocaleDateString("en-PH"),225,y); field("Academic Load",data.totalUnits+" total units",405,y,120); y+=42;
    section("REGISTERED SUBJECTS");
    const cols = [46, 82, 190, 456], widths = [36,108,266,50];
    doc.rect(46,y,pageWidth,20).fill(maroon);
    doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(7);
    ["NO.","SUBJECT CODE","SUBJECT TITLE","UNITS"].forEach((t,i)=>doc.text(t,cols[i]!+5,y+6,{width:widths[i]!-10,align:i===3?"right":"left"}));
    y+=20;
    const rows = data.subjects.length ? data.subjects : [{code:"—",title:"No subjects configured at enrollment",units:0}];
    rows.forEach((s,i)=>{
      if (y > 625) { doc.addPage(); y=48; }
      if (i%2===0) doc.rect(46,y,pageWidth,22).fill("#f4efe5");
      doc.fillColor(ink).font("Helvetica").fontSize(7.5);
      doc.text(String(i+1),cols[0]!+5,y+7,{width:widths[0]!-10});
      doc.text(s.code,cols[1]!+5,y+7,{width:widths[1]!-10});
      doc.text(s.title,cols[2]!+5,y+7,{width:widths[2]!-10});
      doc.text(String(s.units),cols[3]!+5,y+7,{width:widths[3]!-10,align:"right"});
      y+=22;
    });
    y+=8; doc.fillColor(maroon).font("Helvetica-Bold").fontSize(8).text("TOTAL ACADEMIC UNITS",46,y,{width:pageWidth-55,align:"right"});
    doc.text(String(data.totalUnits),doc.page.width-94,y,{width:48,align:"right"}); y+=28;
    if (y > 690) { doc.addPage(); y=48; }
    doc.moveTo(46,y).lineTo(doc.page.width-46,y).lineWidth(.7).stroke(gold); y+=14;
    const code = ("*"+data.verificationCode.toUpperCase()+"*").split("");
    let bx=60, by=y+4, barHeight=42;
    code.forEach((char,ci)=>{
      const pattern=CODE39[char] ?? "nnnwwnwnn";
      pattern.split("").forEach((part,i)=>{ const w=part==="w"?2.2:0.8; if(i%2===0) doc.rect(bx,by,w,barHeight).fill(ink); bx+=w; });
      if(ci<code.length-1) bx+=0.8;
    });
    doc.fillColor(ink).font("Helvetica-Bold").fontSize(8).text(data.verificationCode,46,y+52,{width:pageWidth,align:"center"});
    doc.fillColor(muted).font("Helvetica").fontSize(6.5).text("SCAN OR ENTER CODE AT THE PMC OCS VERIFICATION PORTAL",46,y+64,{width:pageWidth,align:"center"});
    doc.fillColor(maroon).font("Helvetica-Bold").fontSize(8).text("OFFICIAL DIGITAL RECORD",46,y+86,{width:pageWidth,align:"center"});
    doc.fillColor(muted).font("Helvetica").fontSize(7).text("This certificate is valid only while its verification status is ISSUED. Any alteration invalidates this document. PMC OCS is a fictional Roblox roleplay academy.",46,y+99,{width:pageWidth,align:"center"});
    doc.end();
    return finished;
  }
}
