import {glyph} from "./icons.js";

// Small inert illustrations. No widget code or saved values are read here.
function shape(tag, attrs) {
    const node = document.createElementNS("http://www.w3.org/2000/svg",tag);
    for (const [key,value] of Object.entries(attrs)) node.setAttribute(key,value);
    return node;
}
const ink = "var(--art-ink)";
const paper = "var(--art-paper)";
const tint = "var(--art-tint)";
const tone = "var(--art-tone)";
const accent = `color-mix(in srgb,${tone} 72%,${ink})`;
const swatches = ["#ed7469","#f7b747","#45ae89","#4899dd","#9871cc"].map(
    color => `color-mix(in srgb,${color} 80%,${tone})`);
function box(parent,x,y,width,height,r,fill) {
    const rect = shape("rect",{x,y,width,height,rx:r,fill});
    parent.append(rect);
    return rect;
}
function dot(parent,cx,cy,r,fill) {
    const circle = shape("circle",{cx,cy,r,fill});
    parent.append(circle);
    return circle;
}
function line(parent,d,stroke,width = 2) {
    const path = shape("path",{d,stroke,fill:"none","stroke-linecap":"round","stroke-linejoin":"round","stroke-width":width});
    parent.append(path);
    return path;
}
function icon(parent,type,x,y,size,color) {
    const svg = glyph(type,size);
    svg.setAttribute("x",x);
    svg.setAttribute("y",y);
    svg.style.color = color;
    parent.append(svg);
}
function text(parent,value,x,y,size,color = ink) {
    const node = shape("text",{x,y,fill:color,"font-size":size,"font-weight":600,"text-anchor":"middle"});
    node.textContent = value;
    parent.append(node);
}
function canvas(width,height) {
    return shape("svg",{viewBox:"0 0 "+width+" "+height, "aria-hidden":true, focusable:false, class:"board-art"});
}
function clock(parent,x,y,r) {
    for (let n=0; n<12; n++) {
        const angle = n*Math.PI/6;
        dot(parent,x+Math.sin(angle)*r*.8,y+Math.cos(angle)*r*.8,r*.24,tone);
    }
    dot(parent,x,y,r*.89,tone);
    for (let n=0; n<12; n++) {
        const angle = n*Math.PI/6;
        dot(parent,x+Math.sin(angle)*r*.76,y+Math.cos(angle)*r*.76,n%3 ? 1 : 1.8,paper);
    }
    line(parent,`M${x-r*.34} ${y-r*.23} L${x} ${y} l${r*.45} ${-r*.36}`,paper,r*.1);
    dot(parent,x,y,r*.08,paper);
}
function meter(parent,x,y,r,progress) {
    dot(parent,x,y,r,paper);
    for (const frac of [1,progress]) {
        const arc = dot(parent,x,y,r*.78,"none");
        arc.setAttribute("stroke",frac === 1 ? tint : tone);
        arc.setAttribute("stroke-width",r*.18);
        arc.setAttribute("stroke-linecap","round");
        arc.setAttribute("pathLength","100");
        arc.setAttribute("stroke-dasharray",frac*100+" 100");
        arc.setAttribute("transform",`rotate(-90 ${x} ${y})`);
    }
}
function tasks(parent,x,y,w,h) {
    box(parent,x,y,w,h,12,paper);
    for (let n=0;n<3;n++) {
        const cy = y+(n+.95)*h/4;
        dot(parent,x+15,cy,5,n ? tint : tone);
        if (!n) line(parent,`M${x+13} ${cy}l1.5 1.5 3-3`,paper,1.3);
        box(parent,x+26,cy-2,w*(n === 1 ? .4 : .56),4,2,n===1 ? tone : tint);
    }
}

export function studioArt() {
    const art = canvas(272,142);
    const back = shape("g",{transform:"rotate(9 187 73)"});
    box(back,137,12,104,94,19,tint);
    for(let i=0; i<6; i++) box(back,152+i*12,74-[14,28,18,39,50,31][i],7,[14,28,18,39,50,31][i],4,tone);
    box(back,152,84,63,6,3,paper);
    art.append(back);
    const front = shape("g",{transform:"rotate(-7 107 78)"});
    tasks(front,48,47,113,82);
    art.append(front);
    clock(art,92,40,33);
    meter(art,180,102,34,.68);
    icon(art,"habits",168,90,24,ink);
    icon(art,"custom",16,66,23,ink);
    icon(art,"custom",234,90,26,tone);
    return art;
}

export function thumbnail(type) {
    const art = canvas(164,88);
    switch(type) {
        case "today": tasks(art,26,9,112,70); break;
        case "calendar":
            box(art,33,7,98,74,14,paper);
            box(art,45,17,38,5,2.5,tone);
            for (let i=0;i<28;i++) dot(art,46+i%7*12,33+Math.floor(i/7)*12,i===12?5:2.1,
                i===12 ? tone : i<3 || i>24 ? tint : ink);
            break;
        case "notes": case "snippets": case "vocabulary":
            box(art,37,13,80,62,10,tone).setAttribute("transform","rotate(-10 77 44)");
            box(art,46,10,80,64,10,paper);
            if (type==="vocabulary") text(art,"Aa",86,48,24);
            else {
                for (let i=0;i<4;i++) box(art,57+(type==="snippets" && i%2 ? 9 : 0),23+i*10,[49,37,51,25][i],4,2,i===0?tone:tint);
                icon(art,type==="notes"?"edit":"devtools",103,52,22,ink);
            }
            break;
        case "kanban":
            for (let i=0;i<3;i++) {
                const x=19+i*44;
                box(art,x,11,38,66,8,paper);
                box(art,x+6,19,20,4,2,ink);
                for(let j=0;j<[3,1,2][i];j++) box(art,x+5,28+j*15,28,12,3,j===0?tone:tint);
            }
            break;
        case "progress": case "pomodoro": case "countdown":
            meter(art,82,44,38,type === "progress" ? .73 : .42);
            text(art,type==="progress"?"73%":type==="pomodoro"?"25:00":"14",82,49,14);
            break;
        case "breathing":
            dot(art,82,44,38,"none").setAttribute("stroke",accent);
            for (let i=0;i<6;i++) {
                const petal = dot(art,82,30,19,accent);
                petal.setAttribute("opacity",.26);
                petal.setAttribute("transform",`rotate(${i*60} 82 44)`);
            }
            dot(art,115,25,3.5,accent);
            dot(art,82,44,17,paper);
            icon(art,type,70,32,24,ink);
            break;
        case "water":
            art.setAttribute("direction","ltr");
            box(art,18,11,128,66,16,paper);
            line(art,"M29 22h37l-5 41q-.5 4-5 4H39q-4.5 0-5-4Z",ink,2.5);
            art.append(shape("path",{d:"M34 38q6-4 14 0t13 0l-3 23q0 2-3 2H40q-3 0-3-2Z",fill:accent}));
            icon(art,type,39,42,17,paper);
            text(art,"5 / 8",104,46,21);
            for (let i=0;i<8;i++) box(art,75+i*7.5,54,5,9,2.5,i<5?accent:tint);
            break;
        case "stopwatch":
            box(art,20,10,124,68,16,paper);
            text(art,"01:24.36",82,40,23);
            box(art,30,50,72,18,9,tint);
            line(art,"M40 64V54h8l-2 3 2 3h-8",ink,1.5);
            text(art,"00:38.12",74,63,11);
            box(art,106,50,28,18,9,accent);
            line(art,"M118 56v6m4-6v6",paper,2.5);
            break;
        case "meeting":
            box(art,17,11,62,66,14,paper);
            box(art,85,11,62,66,14,ink);
            dot(art,48,27,5,accent);
            for (let i=0;i<8;i++) line(art,"M48 17v2",accent,1.7).setAttribute("transform",`rotate(${i*45} 48 27)`);
            art.append(shape("path",{d:"M118 18a9 9 0 1 0 7 12 8 8 0 0 1-7-12Z",fill:paper}));
            dot(art,123,21,1.5,paper);
            text(art,"12:00",48,54,16);
            text(art,"21:00",116,54,16,paper);
            text(art,"UTC",48,67,9);
            text(art,"JST",116,67,9,paper);
            break;
        case "clock": clock(art,82,44,37); break;
        case "weather":
            dot(art,100,32,23,tone);
            dot(art,53,51,17,paper); dot(art,75,41,22,paper); dot(art,102,53,15,paper);
            box(art,52,48,51,20,4,paper);
            text(art,"23°",74,56,17);
            break;
        case "habits": case "github":
            box(art,22,13,120,62,11,paper);
            for(let i=0;i<45;i++) box(art,30+(i%9)*12,21+Math.floor(i/9)*10,9,7,2,
                [tone,tint,ink,tint,tone][(i*7+Math.floor(i/4))%5]);
            break;
        case "music": case "ambient":
            for(let i=0;i<21;i++) {
                const h=6+Math.pow(Math.sin(i*.88+.6),2)*Math.sin(i*Math.PI/20)*56;
                box(art,20+i*6,44-h/2,3.5,h,2,i<12 ? tone : ink);
            }
            if(type==="music") {
                dot(art,82,44,22,paper);
                icon(art,type,70,32,24,ink);
            }
            break;
        case "photos":
            box(art,28,8,108,72,13,paper);
            dot(art,107,30,11,tone);
            art.append(shape("path",{d:"M35 65 64 30 89 56 106 44 129 65Q129 73 121 73H43Q35 73 35 65Z",fill:tint}));
            art.append(shape("path",{d:"M35 65 54 47 81 61 93 52 129 65Q129 73 121 73H43Q35 73 35 65Z",fill:tone}));
            break;
        case "sketch":
            box(art,26,8,112,72,14,paper);
            line(art,"M39 53C47 39 67 18 76 24S55 53 66 56 88 31 93 38 77 57 91 57Q98 57 109 48",accent,4);
            line(art,"M56 66q17-6 42-3",swatches[0],3);
            line(art,"M48 21v8m-4-4h8M90 23v5m-2.5-2.5h5",swatches[1],2.5);
            icon(art,type,105,25,27,ink);
            break;
        case "palette":
            swatches.forEach((color,i) => {
                const card = shape("g",{transform:`rotate(${(i-2)*31} 82 65)`});
                box(card,68,7,28,71,7,paper);
                box(card,70,9,24,23,5,color);
                box(card,70,34,24,18,4,`color-mix(in srgb,${color} 60%,${paper})`);
                box(card,70,54,24,22,5,`color-mix(in srgb,${color} 30%,${paper})`);
                art.append(card);
            });
            dot(art,82,65,5,paper);
            dot(art,82,65,2.5,ink);
            break;
        case "calculator":
            box(art,48,6,68,76,12,paper);
            text(art,"42",90,27,16);
            for(let i=0;i<12;i++) dot(art,60+i%4*15,39+Math.floor(i/4)*15,5,i%4===3?tone:tint);
            break;
        case "status": case "battery":
            box(art,24,18,116,52,16,paper);
            if (type==="status") line(art,"M36 44h21l7-13 12 26 11-30 10 17h31",tone,4);
            else {
                box(art,33,27,74,34,10,tint);
                text(art,"76%",70,51,17);
                line(art,"M123 34l-6 11h7l-5 10",tone,3);
            }
            break;
        case "currency": case "converter":
            box(art,25,10,114,30,12,paper);
            box(art,25,48,114,30,12,tint);
            text(art,type==="currency"?"$ 100":"1 km",71,30,13);
            text(art,type==="currency"?"€ 92":"1,000 m",71,68,13);
            dot(art,119,44,14,tone);
            icon(art,"converter",110,35,18,paper);
            break;
        case "devtools":
            box(art,25,10,114,68,12,ink);
            for(let i=0;i<3;i++) dot(art,38+i*8,20,2.2,paper);
            icon(art,type,64,30,36,paper);
            break;
        case "hackernews": case "rss":
            for (let n=0;n<3;n++) {
                box(art,23,8+n*25,118,22,8,paper);
                dot(art,36,19+n*25,5,tone);
                box(art,48,17+n*25,70-n*9,4,2,n?tint:ink);
            }
            break;
        case "custom":
            box(art,34,8,96,72,17,paper);
            text(art,"10:08",82,43,22);
            box(art,53,54,58,8,4,tint); box(art,53,54,37,8,4,tone);
            break;
        default:
            box(art,32,9,100,70,14,paper);
            icon(art,type,67,16,30,tone);
            box(art,47,52,70,5,2.5,ink);
            box(art,58,62,48,4,2,tint);
    }
    return art;
}
