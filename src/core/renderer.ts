import { Canvas, CanvasKit, FontMgr, Paint, Paragraph, ParagraphStyle, Path, TextStyle } from "canvaskit-wasm";

// Habilitar logs de diagnóstico para depuración de problemas con superficies/redimensionado
const DIAG_LOGS = true;
import { getNode, Node, nodes, ocupadoPor, selectedNodesIds } from "../models/nodes";
import { calculateDiagramBounds, getConnectionPathData, getSVGPathFromConnectionData, NodeToNode } from "../utils/path";
import { HexToColor } from "../utils/color";
import { obtenerColorTexto } from "../utils/color";
import { GRID_SIZE } from "../utils/math";
import { dataFlowResult, flowConecctions, selectionRect } from "../views/Editor/Editor";
import { nodusCanvas } from "../core/NodusCanvas";
import { Connection, connections, selectedConnectionId, setConnections } from "../models/connections";
import { pings } from "../models/ping";
import { removeToast, showToast, ToastType } from "../models/toast";
import { save } from "@tauri-apps/plugin-dialog";
import { writeFile } from "@tauri-apps/plugin-fs";
import { createSignal } from "solid-js";
import { userData } from "../models/userStore";
import { estimateTextLayout, renderTextToSvg } from "../utils/svgtextLayout";
import { nodusPluginManager } from "../plugins/plugins";
import { appTheme } from "./themes";
import { dynamicsManager } from "./dynamics";

// Cache de pinturas reutilizables
const paintCache = new Map<string, Paint>();
const pathCache = new Map<string, Path>();
const paragraphCache = new Map<string, Paragraph>();
const styleCache = new Map<string, TextStyle>();
interface ParagraphRun { text: string; style: TextStyle; }

const monospaceFont = "Pointfree";
const normalFont = "Inter 28pt Medium";

let cacheVersion = 0;

function addCacheVersion(key: string){
    return `v${cacheVersion}_${key}`;
}

function getPaint(CK: CanvasKit, key: string, init: (paint: Paint) => void): Paint {

    key = addCacheVersion(key);

    let paint = paintCache.get(key);

    if(!paint){
        paint = new CK.Paint();

        paintCache.set(key, paint);
    }
    
    init(paint);

    return paint;
}

function getPath(CK: CanvasKit, key: string): Path {
    key = addCacheVersion(key);

    let path = pathCache.get(key);

    if(!path){
        path = new CK.Path();

        pathCache.set(key, path);
    }
    
    return path;
}

function getParagraph(CK: CanvasKit, text: string, style: any, fontMgr: FontMgr, key: string): Paragraph {

    key = addCacheVersion(key);

    let paragraph = paragraphCache.get(key);

    if(!paragraph){
        const builder = CK.ParagraphBuilder.Make(style, fontMgr);
        builder.addText(`${text}`);
        paragraph = builder.build();
        builder.delete();

        paragraphCache.set(key, paragraph);
    }
    return paragraph;
}

function getRichParagraph(
    CK: CanvasKit,
    runs: ParagraphRun[],
    style: ParagraphStyle,
    fontMgr: FontMgr,
    key: string
): Paragraph {
    key = addCacheVersion(key);
    let paragraph = paragraphCache.get(key);
    if(!paragraph) {
        const builder = CK.ParagraphBuilder.Make(style, fontMgr);
        for (const r of runs) {
            if(!r.text) continue;
            builder.pushStyle(r.style);
            builder.addText(r.text);
            builder.pop();
        }
        paragraph = builder.build();
        builder.delete();
        paragraphCache.set(key, paragraph);
    }
    return paragraph;
}

function getTextStyle(
    CK: CanvasKit,
    o: {
        color: string;
        fontSize: number;
        bold: boolean;
        italic: boolean;
        underline: boolean;
        strike: boolean;
        code: boolean;
        dashed: boolean
    }
) : TextStyle {
    const key = `${o.color}|${o.fontSize}|${o.bold}|${o.italic}|${o.underline}|${o.strike}|${o.code}|${o.dashed}`;

    let s = styleCache.get(key);

    if (!s){
        s = new CK.TextStyle({
            color: CK.parseColorString(o.color),
            fontSize: o.fontSize,
            fontFamilies: o.code ? [monospaceFont] : [normalFont],
            fontStyle: {
                weight: o.bold ? CK.FontWeight.Bold : CK.FontWeight.Normal,
                slant: o.italic ? CK.FontSlant.Italic : CK.FontSlant.Upright,
            },
            decoration: o.underline ? CK.UnderlineDecoration
                    : o.strike   ? CK.LineThroughDecoration
                    : CK.NoDecoration,
            decorationColor: CK.parseColorString(o.color),
            decorationThickness: o.underline ? 2 : 1,
            decorationStyle: o.dashed ? CK.DecorationStyle.Dashed : CK.DecorationStyle.Solid,
            heightMultiplier: o.code ? 1.6 : 1.12
        });
        styleCache.set(key, s);
    }

    return s;
}

// Limpiar caché cuando cambia el zoom (para textos que dependen del tamaño)
export function invalidateParagraphCache() {
    
    paragraphCache.forEach(paragraph => {
        if(!paragraph.isDeleted()) paragraph.delete();
    });

    paragraphCache.clear();

    styleCache.clear();

}

export function invalidateAllResources() {

    cacheVersion++;

    paintCache.forEach(paint => {
        if(!paint.isDeleted()) paint.delete();
    });

    paintCache.clear();

    pathCache.forEach(path => {
        if(!path.isDeleted()) path.delete();
    });

    pathCache.clear();

    styleCache.clear();
}

export const drawNodeOpcionalText = (CK: CanvasKit, node: Node, exportCanvas?: Canvas) => {

    if(!nodusCanvas.canDraw() && !exportCanvas) return;

    const canvas = exportCanvas || nodusCanvas.getCanvas();

    if(node.properties.textAbove){
        const textAboveStyle = new CK.TextStyle({
            color: CK.parseColorString(node.properties.textAboveColor || appTheme().text),
            fontSize: node.properties.textAboveFontSize || 12,
            fontFamilies: [normalFont]
        });

        const textAboveParagraphStyle = new CK.ParagraphStyle({
            textStyle: textAboveStyle,
            textAlign: CK.TextAlign.Center,
        });

        const textAboveParagraph = getParagraph(CK, node.properties.textAbove, textAboveParagraphStyle, nodusCanvas.getFont()!, `text_above_${node.id}_${node.properties.textAbove}`);

        textAboveParagraph.layout(node.width);
        canvas.drawParagraph(textAboveParagraph, node.x, node.y - textAboveParagraph.getHeight() - (node.properties.textOffset || 5));
    }

    if(node.properties.textBelow){
        const textBelowStyle = new CK.TextStyle({
            color: CK.parseColorString(node.properties.textBelowColor || appTheme().text),
            fontSize: node.properties.textBelowFontSize || 12,
            fontFamilies: [normalFont]
        });

        const textBelowParagraphStyle = new CK.ParagraphStyle({
            textStyle: textBelowStyle,
            textAlign: CK.TextAlign.Center,
        });

        const textBelowParagraph = getParagraph(CK, node.properties.textBelow, textBelowParagraphStyle, nodusCanvas.getFont()!, `text_below_${node.id}_${node.properties.textAbove}`);

        textBelowParagraph.layout(node.width);
        canvas.drawParagraph(textBelowParagraph, node.x, node.y + node.height + (node.properties.textOffset || 5));
    }

    if(node.properties.textLeft){
        const textLeftStyle = new CK.TextStyle({
            color: CK.parseColorString(node.properties.textLeftColor || appTheme().text),
            fontSize: node.properties.textLeftFontSize || 12,
            fontFamilies: [normalFont]
        });

        const textLeftParagraphStyle = new CK.ParagraphStyle({
            textStyle: textLeftStyle,
            textAlign: CK.TextAlign.Right,
        });

        const textLeftParagraph = getParagraph(CK, node.properties.textLeft, textLeftParagraphStyle, nodusCanvas.getFont()!, `text_left_${node.id}_${node.properties.textAbove}`);

        textLeftParagraph.layout(200);
        canvas.drawParagraph(textLeftParagraph, node.x - textLeftParagraph.getMaxWidth() - (node.properties.textOffset || 5), node.y + (node.height / 2) - (textLeftParagraph.getHeight() / 2));

    }

    if(node.properties.textRight){
        const textRightStyle = new CK.TextStyle({
            color: CK.parseColorString(node.properties.textRightColor || appTheme().text),
            fontSize: node.properties.textRightFontSize || 12,
            fontFamilies: [normalFont]
        });

        const textRightParagraphStyle = new CK.ParagraphStyle({
            textStyle: textRightStyle,
            textAlign: CK.TextAlign.Left,
        });
        
        const textRightParagraph = getParagraph(CK, node.properties.textRight, textRightParagraphStyle, nodusCanvas.getFont()!, `text_right_${node.id}_${node.properties.textAbove}`);

        textRightParagraph.layout(200);
        canvas.drawParagraph(textRightParagraph, node.x + node.width + (node.properties.textOffset || 5), node.y + (node.height / 2) - (textRightParagraph.getHeight() / 2));
    }
};

export const getNodePath = (CK: CanvasKit, node: Node): Path => {
    const rectBounds = CK.LTRBRect(node.x, node.y, node.x + node.width, node.y + node.height);
    const safeRadius = Number(node.radius) || 0;
    const path = getPath(CK, `node_geom_${node.id}`);
    path.rewind();

    switch(node.style) {
        case 2:
            path.addOval(rectBounds);
            break;
        case 3:
            const cx = node.x + node.width / 2;
            const cy = node.y + node.height / 2;
            path.moveTo(cx, node.y);
            path.lineTo(node.x + node.width, cy);
            path.lineTo(cx, node.y + node.height);
            path.lineTo(node.x, cy);
            path.close();
            break;
        default:
            const rrect = CK.RRectXY(rectBounds, safeRadius, safeRadius);
            path.addRRect(rrect);
    }
    return path;
}

export const drawNode = (CK: CanvasKit, node: Node, exportCanvas? : Canvas) => {

    if(!nodusCanvas.canDraw() && !exportCanvas) return;
    const canvas = exportCanvas || nodusCanvas.getCanvas();

    const color = HexToColor(node.color);
    const fillColor = CK.Color(color[0], color[1], color[2], node.opacity);

    const safeRadius = Number(node.radius) || 0;

    const rectBounds = CK.LTRBRect(node.x, node.y, node.x + node.width, node.y + node.height);

    if(node.properties.dashedBorder){
        const paint = getPaint(CK, `dashed_border_${node.id}`, (p) => {
            p.setAntiAlias(true);
            p.setDither(true);
            p.setStyle(CK.PaintStyle.Stroke);
            p.setColor(CK.parseColorString(node.color));
        });
        
        let dash = 3;

        try{
            dash = parseInt(node.properties.dashedBorder) || 3;

        } catch (_) {

        }

        if(!dash || dash == null){
            dash = 3;
        }

        const dashPathEffect = CK.PathEffect.MakeDash([dash, dash], 0);
        const borderWidth = node.properties.borderWidth || 2;
        const path = getPath(CK, `dashed_border_${node.id}`);
        path.rewind();

        switch(node.style){
            case 2:
                path.addOval(rectBounds);
                break;
            case 3:
                const cx = node.x + node.width / 2;
                const cy = node.y + node.height / 2;
                path.moveTo(cx, node.y);
                path.lineTo(node.x + node.width, cy);
                path.lineTo(cx, node.y + node.height);
                path.lineTo(node.x, cy);
                path.close();
                break;
            default:
                const rrect = CK.RRectXY(rectBounds, safeRadius, safeRadius);
                path.addRRect(rrect);
        }

        paint.setPathEffect(dashPathEffect);
        paint.setStrokeWidth(borderWidth);
        canvas.drawPath(path, paint);
        paint.setPathEffect(null);
        dashPathEffect.delete();
    } else {
        const fillPaint = getPaint(CK, `fill_${node.id}`, (p) => {
            p.setAntiAlias(true);
            p.setDither(true);
            p.setStyle(CK.PaintStyle.Fill);
            p.setColor(fillColor);
        });

        switch(node.style){
            case 2:
                canvas.drawOval(rectBounds, fillPaint);
                break;
            case 3:
                const shapePath = getPath(CK, `shape_fill_${node.id}`);
                shapePath.rewind();
                const cx = node.x + node.width / 2;
                const cy = node.y + node.height / 2;
                shapePath.moveTo(cx, node.y);
                shapePath.lineTo(node.x + node.width, cy);
                shapePath.lineTo(cx, node.y + node.height);
                shapePath.lineTo(node.x, cy);
                shapePath.close();
                canvas.drawPath(shapePath, fillPaint);
                break;
            default:
                const rrect = CK.RRectXY(rectBounds, safeRadius, safeRadius);

                canvas.drawRRect(rrect, fillPaint);
        }
    }
    
    if(node.properties.doubleBorder && !node.properties.dashedBorder){
        const borderPaint = getPaint(CK, `double_border_${node.id}`, (p) => {
            p.setStyle(CK.PaintStyle.Stroke);
            p.setStrokeWidth(3);
            p.setAntiAlias(true);
            p.setColor(fillColor);
        });

        switch(node.style){
            case 2:
                canvas.drawOval(CK.LTRBRect(node.x - 6, node.y - 6, node.x + node.width + 6, node.y + node.height + 6), borderPaint);
                break;
            case 3:
                const diamondPath = getPath(CK, `double_border_${node.id}`);
                diamondPath.rewind();
                const cx = node.x + node.width / 2;
                const cy = node.y + node.height / 2;
                diamondPath.moveTo(cx, node.y - 6);
                diamondPath.lineTo(node.x + node.width + 6, cy);
                diamondPath.lineTo(cx, node.y + node.height + 6);
                diamondPath.lineTo(node.x - 6, cy);
                diamondPath.close();
                canvas.drawPath(diamondPath, borderPaint);
                break;
            default:
                const rrectBorder = CK.RRectXY(CK.LTRBRect(node.x - 6, node.y - 6, node.x + node.width + 6, node.y + node.height + 6), safeRadius + 6, safeRadius + 6);
                canvas.drawRRect(rrectBorder, borderPaint);
        }
    }

    if(node.properties.disjointMembership){
        const semiPaint = getPaint(CK, `disjount_membership_${node.id}`, (p) => {
            p.setStyle(CK.PaintStyle.Stroke);
            p.setStrokeWidth(2);
            p.setAntiAlias(true);
            p.setColor(CK.parseColorString(node.color));
        });
        const semiPath = getPath(CK, `disjount_membership_${node.id}`);
        semiPath.rewind();
        const cx = node.x + node.width / 2;
        const height = node.y + node.height;
        semiPath.moveTo(node.x - 60, height + 40);
        semiPath.quadTo(cx, node.y + node.height + 100, node.x + node.width + 60, height + 40);
        canvas.drawPath(semiPath, semiPaint);
    } else if(node.properties.overlappingMembership){
        const overlapPaint = getPaint(CK, `disjount_membership_${node.id}`, (p) => {
            p.setStyle(CK.PaintStyle.Stroke);
            p.setStrokeWidth(2);
            p.setAntiAlias(true);
            p.setColor(CK.parseColorString(node.color));
        });
        const overlapPath = getPath(CK, `overlap_membership_${node.id}`);
        overlapPath.rewind();
        const y = node.y + node.height + 40;
        overlapPath.moveTo(node.x - 60, y);
        overlapPath.lineTo(node.x + node.width + 60, y);
        overlapPath.dash(5, 5, 0);
        canvas.drawPath(overlapPath, overlapPaint);
    }

    if(!exportCanvas){
        const user = ocupadoPor(node.id);
        if(user){
            const occupiedPaint = getPaint(CK, `occupies_paint_${node.id}`, (p) => {
                p.setAlphaf(1);
                p.setStyle(CK.PaintStyle.Stroke);
                p.setStrokeWidth(5);
                p.setAntiAlias(true);
                p.setColor(CK.parseColorString(user.color));
            });

            if(node.style === 2){
                canvas.drawOval(CK.LTRBRect(node.x - 5, node.y - 5, node.x + node.width + 5, node.y + node.height + 5), occupiedPaint);
            } else if(node.style === 3){
                const bigPath = getPath(CK, `occupied_${node.id}`);
                bigPath.rewind();
                const bx = node.x + node.width / 2;
                const by = node.y + node.height / 2;
                bigPath.moveTo(bx, node.y - 5);
                bigPath.lineTo(node.x + node.width + 5, by);
                bigPath.lineTo(bx, node.y + node.height + 5);
                bigPath.lineTo(node.x - 5, by);
                bigPath.close();
                canvas.drawPath(bigPath, occupiedPaint);
            } else {
                const rect2 = CK.RRectXY(CK.LTRBRect(node.x - 5, node.y - 5, node.x + node.width + 5, node.y + node.height + 5), safeRadius + 5, safeRadius + 5);
                canvas.drawRRect(rect2, occupiedPaint);
            }

            const textStyle = new CK.TextStyle({
                color: CK.parseColorString(appTheme().text),
                fontSize: 14,
                fontFamilies: [normalFont]        
            });
            const paragraphStyle = new CK.ParagraphStyle({
                textStyle: textStyle,
                textAlign: CK.TextAlign.Left,
            });
            const textParagraph = getParagraph(CK, `Occupied by: ${user.nombre}`, paragraphStyle, nodusCanvas.getFont()!, `occupied_name_${node.id}`);

            textParagraph.layout(300);
            canvas.drawParagraph(textParagraph, node.x + 10, node.y - 22);

        } else if(selectedNodesIds().includes(node.id)){
            const colorText = obtenerColorTexto(node.color);
            const selectedPaint = getPaint(CK, `selected_${node.id}`, (p) => {
                p.setAlphaf(1);
                p.setStyle(CK.PaintStyle.Stroke);
                p.setStrokeWidth(4);
                p.setAntiAlias(true);
                p.setColor(CK.parseColorString(colorText));
            });

            if(node.style === 2){
                canvas.drawOval(CK.LTRBRect(node.x - 2, node.y - 2, node.x + node.width + 2, node.y + node.height + 2), selectedPaint);
            } else if(node.style === 3){
                const selPath = getPath(CK, `selected_${node.id}`);
                selPath.rewind();
                const sx = node.x + node.width / 2;
                const sy = node.y + node.height / 2;
                selPath.moveTo(sx, node.y - 2);
                selPath.lineTo(node.x + node.width + 2, sy);
                selPath.lineTo(sx, node.y + node.height + 2);
                selPath.lineTo(node.x - 2, sy);
                selPath.close();
                canvas.drawPath(selPath, selectedPaint);
            } else {
                const rectSel = CK.RRectXY(CK.LTRBRect(node.x - 2, node.y - 2, node.x + node.width + 2, node.y + node.height + 2), safeRadius + 4, safeRadius + 4);
                canvas.drawRRect(rectSel, selectedPaint);
            }
        }
    }

    drawNodeOpcionalText(CK, node, exportCanvas);
};

export const drawNodeGrid = (CK: CanvasKit, node: Node) => {

    if(!nodusCanvas.canDraw()) return;

    const canvas = nodusCanvas.getCanvas();

    const paint = getPaint(CK, `grid_${node.id}`, (p) => {
        p.setStyle(CK.PaintStyle.Stroke);
        p.setStrokeWidth(1 / nodusCanvas.camera.zoom());
        p.setAntiAlias(true);
        p.setColor(CK.parseColorString(appTheme().neutro));
    });

    const startX = -nodusCanvas.camera.offsetX() / nodusCanvas.camera.zoom();
    const startY = -nodusCanvas.camera.offsetY() / nodusCanvas.camera.zoom();
    const endX = startX + nodusCanvas.camera.getWordlSize().width;
    const endY = startY + nodusCanvas.camera.getWordlSize().height;
    
    canvas.drawLine(node.x + node.width, startY, node.x + node.width, endY, paint);
    canvas.drawLine(node.x, startY, node.x, endY, paint);
    canvas.drawLine(startX, node.y, endX, node.y, paint);
    canvas.drawLine(startX, node.y + node.height, endX, node.y + node.height, paint);
};

export const drawSnapGuides = (
    CK: CanvasKit,
    guides: {axis: "x" | "y", position: number, from: {x: number, y: number}, to: {x: number, y: number}}[]
) => {
    if(!nodusCanvas.canDraw() || guides.length === 0) return;

    const canvas = nodusCanvas.getCanvas();
    const zoom = nodusCanvas.camera.zoom();
    const startX = -nodusCanvas.camera.offsetX() / zoom;
    const startY = -nodusCanvas.camera.offsetY() / zoom;
    const endX = startX + nodusCanvas.camera.getWordlSize().width;
    const endY = startY + nodusCanvas.camera.getWordlSize().height;

    const paint = getPaint(CK, "snap_alignment_guides", p => {
        p.setStyle(CK.PaintStyle.Stroke);
        p.setStrokeWidth(1 / zoom);
        p.setAntiAlias(true);
        p.setColor(CK.parseColorString(appTheme().textAcent));
    });

    const verticalPositions = new Set<number>();
    const horizontalPositions = new Set<number>();
    const anchorPositions = new Map<string, {x: number, y: number}>();
    for(const guide of guides){
        if(guide.axis === "x"){
            verticalPositions.add(guide.position);
        } else {
            horizontalPositions.add(guide.position);
        }

        for(const point of [guide.from, guide.to]){
            anchorPositions.set(`${point.x.toFixed(3)},${point.y.toFixed(3)}`, point);
        }
    }

    verticalPositions.forEach(x => canvas.drawLine(x, startY, x, endY, paint));
    horizontalPositions.forEach(y => canvas.drawLine(startX, y, endX, y, paint));

    const anchorPaint = getPaint(CK, "snap_alignment_anchors", p => {
        p.setStyle(CK.PaintStyle.Fill);
        p.setAntiAlias(true);
        p.setColor(CK.parseColorString(appTheme().textAcent));
    });
    anchorPositions.forEach(point => canvas.drawCircle(point.x, point.y, 3 / zoom, anchorPaint));
};

export enum ANCHOR_POINT{
    TOP = "TOP",
    BOTTOM = "BOTTOM",
    LEFT = "LEFT",
    RIGHT = "RIGHT",
    TOP_LEFT = "TOP_LEFT",
    TOP_RIGHT = "TOP_RIGHT",
    BOTTOM_LEFT = "BOTTOM_LEFT",
    BOTTOM_RIGHT = "BOTTOM_RIGHT"
};

const MARGIN_BOX = -20;
const anchorPoints = [
    {x: 0, y: 0, direction: ANCHOR_POINT.TOP_LEFT},
    {x: 0.5, y: 0, direction: ANCHOR_POINT.TOP},
    {x: 1, y: 0, direction: ANCHOR_POINT.TOP_RIGHT},
    {x: 1, y: 0.5, direction: ANCHOR_POINT.RIGHT},
    {x: 1, y: 1, direction: ANCHOR_POINT.BOTTOM_RIGHT},
    {x: 0.5, y: 1, direction: ANCHOR_POINT.BOTTOM},
    {x: 0, y: 1, direction: ANCHOR_POINT.BOTTOM_LEFT},
    {x: 0, y: 0.5, direction: ANCHOR_POINT.LEFT}
];

export const [resizingDots, setResizingDots] = createSignal<{x: number, y: number, direction: ANCHOR_POINT}[]>([]);
export const [focusedPoint, setFocusedPoint] = createSignal<{x: number, y:number, direction: ANCHOR_POINT} | null>(null);
export const [sourceAnchorPoint, setSourceAnchorPoint] = createSignal<{x: number, y:number, direction: ANCHOR_POINT} | null>(null);

export const drawResizingBox = (CK: CanvasKit, nodes: Node[]) => {

    if(!nodusCanvas.canDraw()) return;

    const canvas = nodusCanvas.getCanvas();

    const bounds = calculateDiagramBounds(nodes);
    const rect = CK.XYWHRect(bounds.x - MARGIN_BOX, bounds.y - MARGIN_BOX, bounds.width + MARGIN_BOX * 2, bounds.height + MARGIN_BOX * 2);

    const paint = getPaint(CK, "resizing_box", (p) => {
        p.setStyle(CK.PaintStyle.Stroke);
        p.setStrokeWidth(1 / nodusCanvas.camera.zoom());
        p.setAntiAlias(true);
    });
    paint.setColor(CK.parseColorString(appTheme().resizeNet));
    canvas.drawRect(rect, paint);
    
    const newDots: {x:number, y:number, direction: ANCHOR_POINT}[] = [];
    const fillPaint = getPaint(CK, "resizing_dot_fill", (p) => {
        p.setStyle(CK.PaintStyle.Fill);
        p.setStrokeWidth(1 / nodusCanvas.camera.zoom());
    });
    const strokePaint = getPaint(CK, "resizing_dot_stroke", (p) => {
        p.setStyle(CK.PaintStyle.Stroke);
        p.setStrokeWidth(1 / nodusCanvas.camera.zoom());
    });
    
    anchorPoints.forEach(point => {
        fillPaint.setColor(CK.parseColorString(appTheme().dots));
        strokePaint.setColor(CK.parseColorString(appTheme().dotsBorder));
        
        const absolutePointPosition = {
            x: bounds.x - MARGIN_BOX + (bounds.width + MARGIN_BOX * 2) * point.x,
            y: bounds.y - MARGIN_BOX + (bounds.height + MARGIN_BOX * 2) * point.y
        };

        const pointSize = 4 / nodusCanvas.camera.zoom();

        const anchorRect = CK.XYWHRect(absolutePointPosition.x - pointSize, absolutePointPosition.y - pointSize, pointSize * 2, pointSize * 2);

        canvas.drawRect(anchorRect, fillPaint);
        canvas.drawRect(anchorRect, strokePaint);

        newDots.push({
            x: absolutePointPosition.x,
            y: absolutePointPosition.y,
            direction: point.direction
        });
    });

    setResizingDots(newDots);
};

export function connectionHitTest(
    conn: Connection,
    x: number,
    y: number,
    tolerancePx: number = 6
): boolean {
    const CK = nodusCanvas.getCK();

    if(!CK) return false;

    const fromNode = getNode(conn.from);
    const toNode = getNode(conn.to);

    if(!fromNode || !toNode) return false;

    const tolerance = tolerancePx / nodusCanvas.camera.zoom();

    const path = NodeToNode(CK, fromNode, toNode, conn);
    try {
        return rasterHitTest(CK, path, x, y, tolerance);
    } finally {
        path.delete();
    }
}

function rasterHitTest(
    CK: CanvasKit,
    path: Path,
    x: number,
    y: number,
    tolerance: number
): boolean {
    const pad  = Math.ceil(tolerance) + 2;
    const size = pad * 2;

    const surface = CK.MakeSurface(size, size);
    if (!surface) return false;

    try {
        const canvas = surface.getCanvas();
        canvas.clear(CK.TRANSPARENT);
        canvas.translate(pad - x, pad - y);

        const paint = new CK.Paint();
        paint.setAntiAlias(true);
        paint.setStyle(CK.PaintStyle.Stroke);
        paint.setStrokeWidth(tolerance * 2);
        paint.setColor(CK.WHITE);
        canvas.drawPath(path, paint);
        paint.delete();

        surface.flush();
        const image = surface.makeImageSnapshot();
        const pixels = image.readPixels(0, 0, {
            width: size,
            height: size,
            colorType: CK.ColorType.RGBA_8888,
            alphaType: CK.AlphaType.Unpremul,
            colorSpace: CK.ColorSpace.SRGB,
        });

        let hit = false;
        if (pixels && pixels.length >= size * size * 4) {
            const centerIdx = (pad * size + pad) * 4;
            hit = pixels[centerIdx + 3] > 0;
        }

        image.delete();
        return hit;
    } finally {
        surface.delete();
    }
}

export const drawConnection = (CK: CanvasKit, fromNode: Node, toNode: Node, conn: Connection, exportCanvas?: Canvas) => {

    if(!nodusCanvas.canDraw() && !exportCanvas) return;

    const canvas = exportCanvas || nodusCanvas.getCanvas();

    const linePaint = getPaint(CK, `conn_${conn.id}`, (p) => {
        p.setStyle(CK.PaintStyle.Stroke);
        p.setAntiAlias(true);
        p.setDither(true);
    });
    linePaint.setColor(CK.parseColorString(appTheme().tempConnection)); 
    
    const fromColor = CK.Color(HexToColor(fromNode.color)[0], HexToColor(fromNode.color)[1], HexToColor(fromNode.color)[2]);
    const toColor = CK.Color(HexToColor(toNode.color)[0], HexToColor(toNode.color)[1], HexToColor(toNode.color)[2]);

    const path = NodeToNode(CK, fromNode, toNode, conn);
    
    const shader = CK.Shader.MakeLinearGradient(
            [fromNode.x + fromNode.width / 2, fromNode.y + fromNode.height / 2],
            [toNode.x + toNode.width / 2, toNode.y + toNode.height / 2],
            [fromColor, toColor, fromColor],
            [2 * flowConecctions - 1, 2 * flowConecctions - 0.5, 2 * flowConecctions],
            CK.TileMode.Clamp
        );

    // Mostrar que esta seleccionada
    if(selectedConnectionId() === conn.id && !exportCanvas){
        linePaint.setStrokeWidth((conn.properties.thickness || 3));
        const blurMask = CK.MaskFilter.MakeBlur(CK.BlurStyle.Normal, 5, false);
        linePaint.setMaskFilter(blurMask);
        canvas.drawPath(path, linePaint);
        blurMask.delete();
    } 

    if(conn.properties.dashed){
        path.dash(10, 5, conn.properties.noFlow ? 0 : - flowConecctions * 15);
    }

    if(conn.properties.color){
        linePaint.setColor(CK.parseColorString(conn.properties.color));
    } else {
        linePaint.setShader(shader);
    }
    
    linePaint.setMaskFilter(null);
    linePaint.setStrokeWidth(conn.properties.thickness || 3);
    canvas.drawPath(path, linePaint);

    linePaint.setShader(null);

    // Dibujar texto
    if(conn.properties.label){
        const textStyle = new CK.TextStyle({
            color: CK.parseColorString(conn.properties.labelColor || appTheme().text),
            fontSize: conn.properties.fontSize || 14,
            fontFamilies: [normalFont]
        });
        const textParagraphStyle = new CK.ParagraphStyle({
            textStyle: textStyle,
            textAlign: CK.TextAlign.Center,
        });
        const textParagraph = getParagraph(CK, conn.properties.label, textParagraphStyle, nodusCanvas.getFont()!, `text_conn_${conn.id}_${conn.properties.label}`);
        
        const fromCenter = {
            x: fromNode.x + fromNode.width / 2,
            y: fromNode.y + fromNode.height / 2
        };
        const toCenter = {
            x: toNode.x + toNode.width / 2,
            y: toNode.y + toNode.height / 2
        };
        const midPoint = {
            x: (fromCenter.x + toCenter.x) / 2,
            y: (fromCenter.y + toCenter.y) / 2,
        };


        textParagraph.layout(200);
        canvas.save();
        canvas.translate(midPoint.x, midPoint.y);
        canvas.drawParagraph(textParagraph, -textParagraph.getMaxWidth() / 2, -textParagraph.getHeight() / 2 - (conn.properties.labelPosition || 5));
        canvas.restore();
        
    }

    if (selectedConnectionId() === conn.id && !exportCanvas) {
        const { start, end } = getConnectionPathData(fromNode, toNode, conn);
        const zoom = nodusCanvas.camera.zoom();
        const radius = 6 / zoom;
        const fillPaint = getPaint(CK, `connection_endpoint_fill_${conn.id}`, paint => {
            paint.setStyle(CK.PaintStyle.Fill);
            paint.setAntiAlias(true);
        });
        const strokePaint = getPaint(CK, `connection_endpoint_stroke_${conn.id}`, paint => {
            paint.setStyle(CK.PaintStyle.Stroke);
            paint.setAntiAlias(true);
            paint.setStrokeWidth(1.5 / zoom);
        });

        fillPaint.setColor(CK.parseColorString(appTheme().dots));
        strokePaint.setColor(CK.parseColorString(appTheme().dotsBorder));
        [start, end].forEach(point => {
            canvas.drawCircle(point.x, point.y, radius, fillPaint);
            canvas.drawCircle(point.x, point.y, radius, strokePaint);
        });
    }
    
    const existingPathVisual = conn.path;
    if(existingPathVisual && !existingPathVisual.isDeleted()) {
        existingPathVisual.delete();
    }

    setConnections(c => c.id === conn.id, "path", path.copy());

    path.delete();
    shader.delete();
};

type InlineStyleKey = "bold" | "italic"  | "bolditalic" | "underline" | "strike" | "code";

interface TextRun {
    text: string;
    bolditalic?: boolean;
    bold?: boolean;
    italic?: boolean;
    underline?: boolean;
    strike?: boolean;
    code?: boolean;
    link?: string;
}

const MARKERS: Array<[string, InlineStyleKey]> = [
    ["***", "bolditalic"], ["___", "bolditalic"],
    ["**", "bold"], ["__", "bold"],
    ["~~", "strike"],
    ["*", "italic"], ["_", "italic"],
    ["`", "code"]
];

interface InlineToken {
    kind: "text" | "open" | "close";
    text?: string;
    style?: InlineStyleKey;
    url?: string;
}

function tokenizeInline(text: string): InlineToken[] {
    const tokens: InlineToken[] = [];
    let i = 0;
    let buf = "";
    const flush = () => { if (buf) { tokens.push({ kind: "text", text: buf }); buf = ""; } };

    while (i < text.length) {
        // Links: [texto](url)
        if (text[i] === "[") {
            const cb = text.indexOf("]", i + 1);
            if (cb !== -1 && text[cb + 1] === "(") {
                const cp = text.indexOf(")", cb + 2);
                if (cp !== -1) {
                    flush();
                    tokens.push({
                        kind: "text",
                        text: text.substring(i + 1, cb),
                        url: text.substring(cb + 2, cp),
                    });
                    i = cp + 1;
                    continue;
                }
            }
        }

        let matched = false;
        for (const [marker, style] of MARKERS) {
            if (!text.startsWith(marker, i)) continue;

            const closeIdx = text.indexOf(marker, i + marker.length);
            if (closeIdx !== -1 && closeIdx > i + marker.length) {
                flush();
                tokens.push({ kind: "open", style });
                tokens.push(...tokenizeInline(text.substring(i + marker.length, closeIdx)));
                tokens.push({ kind: "close", style });
                i = closeIdx + marker.length;
            } else {
                // Delimitador sin cierre: literal
                buf += marker;
                i += marker.length;
            }
            matched = true;
            break;
        }
        if (!matched) { buf += text[i]; i++; }
    }
    flush();
    return tokens;
}

export function parseInline(text: string): TextRun[] {
    const runs: TextRun[] = [];
    const stack: InlineStyleKey[] = [];

    for (const t of tokenizeInline(text)) {
        if (t.kind === "open" && t.style) {
            stack.push(t.style);
        } else if (t.kind === "close" && t.style) {
            const idx = stack.lastIndexOf(t.style);
            if (idx !== -1) stack.splice(idx, 1);
        } else if (t.kind === "text" && t.text) {
            const run : TextRun = { text: t.text, link: t.url };
            for (const s of stack) (run as any)[s] = true;
            runs.push(run);
        }
    }
    return runs;
}

type BlockType = "H1" | "H2" | "H3" | "normal";
type BlockAlign = "Left" | "Right" | "Center" | "Justify";
interface TextSection{
    type: BlockType;
    align: BlockAlign;
    runs: TextRun[];
}

const BLOCK_RE = /^(\s*)(?:(\|<>|\|>|\|<|\|-)\s*)?(#{1,3}\s+)?(.*)$/;
const HEADER_TYPE: Record<number, BlockType> = { 1: "H1", 2: "H2", 3: "H3"};

const ALIGN_MAP: Record<string, BlockAlign> = {
    "|>": "Right",
    "|<": "Left",
    "|<>": "Justify",
    "|-": "Center",
};

export function parseSections (text: string) : TextSection[] {
    return text.split("\n").map(line => {
        const m = BLOCK_RE.exec(line);
        if(!m) return { type: "normal", align: "Center", runs: []};

        const align: BlockAlign = m[2] ? ALIGN_MAP[m[2]] ?? "Center" : "Center";
        const type : BlockType = m[3] ? HEADER_TYPE[m[3].trim().length] ?? "normal" : "normal";

        return {
            type,
            align,
            runs: parseInline((m[1] ?? "") + (m[4] ?? ""))
        };
    });
}

const HEADER_DELTA: Record<BlockType, number> = { H1: 10, H2: 5, H3: 2, normal: 0};

const toCKAlign = (CK: CanvasKit, align: BlockAlign) => {
    switch (align) {
        case "Left": return CK.TextAlign.Left;
        case "Right": return CK.TextAlign.Right;
        case "Justify": return CK.TextAlign.Justify;
        case "Center":
        default: return CK.TextAlign.Center;
    }
};

type RunMeta = { start: number; end: number; isCode: boolean };

export const drawNodeText = (CK: CanvasKit, node: Node, fontMgr: FontMgr | null, exportCanvas?: Canvas) => {

    if(!nodusCanvas.canDraw() && !exportCanvas) return;
    if(!fontMgr) return;
    const canvas = exportCanvas || nodusCanvas.getCanvas();

    const baseColor = obtenerColorTexto(node.color);
    const baseSize = Number(node.properties.fontSize || "15");
    const haveUnderline = !!node.properties.underline;
    const dashedUnder = !!node.properties.dashedUnderline;

    const sections = parseSections(node.title || "");
    const built: Array<{ p: Paragraph; runMeta: RunMeta[] }> = [];

    for (const sect of sections) {
        const fontSize = baseSize + HEADER_DELTA[sect.type];

        const resolvedTexts = sect.runs.map(r => {
            if (!r.code) return r.text;
            try { return dynamicsManager.getValue(r.text); }
            catch (e) { console.warn(`[renderer] no se pudo resolver "${r.text}"`, e); return r.text; }
        });

        const signature = [
            "title", node.id, sect.type, sect.align, fontSize, baseColor,
            haveUnderline, dashedUnder, node.width,
            sect.runs.map((r, i) =>
                `${resolvedTexts[i]}:${+!!r.bolditalic}${+!!r.bold}${+!!r.italic}${+!!r.underline}${+!!r.strike}${+!!r.code}`
            ).join("|"),
        ].join("__");

        const paragraphStyle = new CK.ParagraphStyle({
            textStyle: getTextStyle(CK, {
                color: baseColor, fontSize,
                bold: false, italic: false, underline: haveUnderline,
                strike: false, code: false, dashed: dashedUnder
            }),
            textAlign: toCKAlign(CK, sect.align),
        });

        // ── runs + runMeta en paralelo ─────────────────────────────
        const runs: ParagraphRun[] = [];
        const runMeta: RunMeta[] = [];
        let paraOffset = 0;

        const pushRun = (text: string, style: TextStyle, isCode: boolean) => {
            if (!text) return;
            runs.push({ text, style });
            runMeta.push({ start: paraOffset, end: paraOffset + text.length, isCode });
            paraOffset += text.length;
        };

        for (let i = 0; i < sect.runs.length; i++) {
            const r = sect.runs[i];
            const resolved = resolvedTexts[i];

            if (r.code) {
                const normalStyle = getTextStyle(CK, {
                    color: baseColor, fontSize,
                    bold: !!r.bold || !!r.bolditalic,
                    italic: !!r.italic || !!r.bolditalic,
                    underline: haveUnderline || !!r.underline,
                    strike: !!r.strike,
                    code: false,
                    dashed: dashedUnder
                });
                const codeStyle = getTextStyle(CK, {
                    color: appTheme().text, fontSize,
                    bold: !!r.bold || !!r.bolditalic,
                    italic: !!r.italic || !!r.bolditalic,
                    underline: haveUnderline || !!r.underline,
                    strike: !!r.strike,
                    code: true,
                    dashed: dashedUnder
                });

                pushRun("\u2009\u2009", normalStyle, false);   // spacer izquierdo
                pushRun(resolved,  codeStyle,  true);    // ← el código REAL
                pushRun("\u2009\u2009", normalStyle, false);   // spacer derecho
            } else {
                const normalStyle = getTextStyle(CK, {
                    color: baseColor, fontSize,
                    bold: !!r.bold || !!r.bolditalic,
                    italic: !!r.italic || !!r.bolditalic,
                    underline: haveUnderline || !!r.underline,
                    strike: !!r.strike,
                    code: false,
                    dashed: dashedUnder
                });
                pushRun(resolved, normalStyle, false);
            }
        }

        const paragraph = getRichParagraph(CK, runs, paragraphStyle, fontMgr, signature);

        const desiredWidth = node.width - 40;
        if (paragraph.getMaxWidth() !== desiredWidth) {
            paragraph.layout(desiredWidth);
        }

        built.push({ p: paragraph, runMeta });
    }

    const totalHeight = built.reduce((sum, { p }) => sum + p.getHeight(), 0);
    const startY = node.y + (node.height - totalHeight) / 2;

    const PAD_H  = 4;  
    const PAD_V  = 1;
    const RADIUS = 3; 

    const codeBgPaint = new CK.Paint();
    codeBgPaint.setStyle(CK.PaintStyle.Fill);
    codeBgPaint.setAntiAlias(true);

    const userCodeBg = appTheme().overlay;
    codeBgPaint.setColor(CK.parseColorString(userCodeBg)); 

    const readRect = (r: any) => ({
        left:   r.fLeft   ?? r[0],
        top:    r.fTop    ?? r[1],
        right:  r.fRight  ?? r[2],
        bottom: r.fBottom ?? r[3],
    });

    let y = startY;
    for (const { p, runMeta } of built) {

        const codeRanges = runMeta.filter(m => m.isCode && m.end > m.start);

        for (const range of codeRanges) {
            try {
                const boxes = p.getRectsForRange(
                    range.start,
                    range.end,
                    CK.RectHeightStyle.Tight,
                    CK.RectWidthStyle.Tight
                );
                for (const box of boxes) {
                    const r = readRect(box.rect);
                    const rrect = CK.RRectXY(
                        CK.LTRBRect(
                            node.x + 20 + r.left  - PAD_H,
                            y              + r.top    - PAD_V,
                            node.x + 20 + r.right + PAD_H,
                            y              + r.bottom + PAD_V
                        ),
                        RADIUS,
                        RADIUS
                    );
                    canvas.drawRRect(rrect, codeBgPaint);
                }
            } catch (err) {
                console.warn("[renderer] getRectsForRange failed", err);
            }
        }

        canvas.drawParagraph(p, node.x + 20, y);
        y += p.getHeight();
    }
};

export const drawElasticLine = (CK: CanvasKit, fromNode: Node, mousePos: any, startPoint?: {x:number,y:number}, exportCanvas?: Canvas) => {

    if(!nodusCanvas.canDraw() && !exportCanvas) return;

    const canvas = exportCanvas || nodusCanvas.getCanvas();

    const p = getPath(CK, "elastic_line");
    p.rewind();
    const startX = startPoint ? startPoint.x : fromNode.x + fromNode.width / 2;
    const startY = startPoint ? startPoint.y : fromNode.y + fromNode.height / 2;
    
    p.moveTo(startX, startY);
    const cpOffset = (mousePos.x - startX) / 2;
    p.quadTo(startX + cpOffset, startY, mousePos.x, mousePos.y);
    
    const linePaint = getPaint(CK, "elastic_line", (p) => {
        p.setStyle(CK.PaintStyle.Stroke);
        p.setStrokeWidth(2);
        p.setAntiAlias(true);
    });
    linePaint.setColor(CK.parseColorString(appTheme().tempConnection));
    canvas.drawPath(p, linePaint);
};

let gridDotSize = 2;

export const drawGrid = (activePos: {x: number, y: number}) => {

    if(!nodusCanvas.canDraw()) return;

    const scale = nodusCanvas.camera.zoom();
    const offestX = nodusCanvas.camera.offsetX();
    const offestY = nodusCanvas.camera.offsetY();
    const CK = nodusCanvas.getCK();
    const canvas = nodusCanvas.getCanvas();

    const minScreenSpacing = 20;
    const gridSpacing = Math.ceil(minScreenSpacing / (scale * GRID_SIZE)) * GRID_SIZE;
    const dotSize = gridDotSize / scale;
    
    const wordlWidth = window.innerWidth / scale;
    const wordlHeight = window.innerHeight / scale;
    const startX = Math.floor((-offestX / scale) / gridSpacing) * gridSpacing;
    const startY = Math.floor((-offestY / scale) / gridSpacing) * gridSpacing;
    const endX = startX + Math.ceil(wordlWidth / gridSpacing) * gridSpacing;
    const endY = startY + Math.ceil(wordlHeight / gridSpacing) * gridSpacing;

    const paint = getPaint(CK, "dot_grid_unique", (_) => {});
    
    const shader = CK.Shader.MakeRadialGradient(
            [activePos.x, activePos.y],
            350 / scale,
            [CK.Color(180, 180, 180, 0.45), CK.TRANSPARENT],
            [0,1],
            CK.TileMode.Clamp
    );

    paint.setShader(shader);

    for(let x = startX; x < endX; x += gridSpacing){
        for(let y = startY; y < endY; y += gridSpacing){
            canvas.drawCircle(x - dotSize / 2, y - dotSize / 2, dotSize, paint);
        }
    }

    paint.setShader(null);
    shader.delete();
};

export const drawExternalCursor = (x: number, y: number, color: string, name: string) => {

    if(!nodusCanvas.canDraw()) return;

    const scale = nodusCanvas.camera.zoom();
    const CK = nodusCanvas.getCK();
    const canvas = nodusCanvas.getCanvas();

    const paint = getPaint(CK, `cursor_${name}`, (p) => p.setAntiAlias(true));
    const path = getPath(CK, `cursor_path_${name}`);
    path.rewind();
    path.moveTo(0, 0);
    path.lineTo(15 / scale, 12 / scale);
    path.lineTo(5 / scale, 11 / scale);
    path.lineTo(0, 20 / scale);
    path.close();

    canvas.save();
    canvas.translate(x, y);
    
    paint.setStyle(CK.PaintStyle.Stroke);
    paint.setStrokeWidth(2 / scale);
    const blurMask = CK.MaskFilter.MakeBlur(CK.BlurStyle.Normal, 1, false);
    paint.setMaskFilter(blurMask);
    paint.setColor(CK.Color(255,255,255,0.6));
    canvas.drawPath(path, paint);

    paint.setColor(CK.parseColorString(color));
    paint.setStyle(CK.PaintStyle.Fill);
    paint.setMaskFilter(null);
    canvas.drawPath(path, paint);
    blurMask.delete();

    const textStyle = new CK.TextStyle({
        color: CK.WHITE,
        fontSize: 14 / scale,
        fontFamilies: [normalFont]        
    });
    const paragraphStyle = new CK.ParagraphStyle({
        textStyle: textStyle,
        textAlign: CK.TextAlign.Left,
    });
    const paragraph = getParagraph(CK, name, paragraphStyle, nodusCanvas.getFont()!, `cursor_${name}`);
    if (paragraph) {
        try {
            paragraph.layout(300 / scale);
            canvas.drawParagraph(paragraph, 12 / scale, 20 / scale);
        } catch (e) {
            console.warn('drawGrid label: skipped drawing due to error', e);
        }
    } else if (DIAG_LOGS) {
        console.warn(`drawGrid label: missing paragraph for name=${name}`);
    }

    canvas.restore();
};

export const drawPings = () => {

    if(!nodusCanvas.canDraw()) return;

    const scale = nodusCanvas.camera.zoom();
    const now = Date.now();
    const CK = nodusCanvas.getCK();
    const paint = getPaint(CK, "pings", (p) => {
        p.setStyle(CK.PaintStyle.Stroke);
        p.setStrokeWidth(2 / scale);
        p.setAntiAlias(true);
    });

    const canvas = nodusCanvas.getCanvas();

    pings.forEach(ping => {
        const elapsed = now - ping.startTime;
        const progess = elapsed / 1500;

        if (progess >= 1) return;

        const radius = progess * 60 / scale;
        const opacity = 1 - progess;

        paint.setColor(CK.parseColorString(ping.color));
        paint.setAlphaf(opacity);

        canvas.drawCircle(ping.x, ping.y, radius, paint);
        
        if(progess < 0.8){
            canvas.drawCircle(ping.x, ping.y, radius * 0.6, paint);
        }

        paint.setStyle(CK.PaintStyle.Fill);
        canvas.drawCircle(ping.x, ping.y, (4 / scale) * (1 - progess), paint);
        paint.setStyle(CK.PaintStyle.Stroke);
    });
};

export const drawFloatingDataFlow = () => {
  if (!nodusCanvas.canDraw()) return;

  const result = dataFlowResult();
  if (!result) return;

  const ck = nodusCanvas.getCK();
  const canvas = nodusCanvas.getCanvas();
  const center = nodusCanvas.camera.getWorldCenter();

  // 1. Configuración de dimensiones
  const paddingX = 14;
  const paddingY = 8;
  const borderRadius = 8;
  const fontSize = 13;

  const font = new ck.Font(null, fontSize);

  const glyphs = font.getGlyphIDs(result);
  const widths = font.getGlyphWidths(glyphs); // Devuelve Float32Array con el ancho de cada carácter
  const textWidth = widths.reduce((acc: number, w: number) => acc + w, 0);

  const metrics = font.getMetrics(); 
  const textHeight = metrics.descent - metrics.ascent;

  const pillWidth = Math.max(textWidth + paddingX * 2, 40);
  const pillHeight = textHeight + paddingY * 2;

  const left = center.x - pillWidth / 2;
  const top = center.y - pillHeight / 2;
  const right = center.x + pillWidth / 2;
  const bottom = center.y + pillHeight / 2;

  const rrect = ck.RRectXY(
    ck.LTRBRect(left, top, right, bottom),
    borderRadius,
    borderRadius
  );

  // 4. Pinturas (Paints)
  const shadowPaint = new ck.Paint();
  shadowPaint.setColor(ck.parseColorString(appTheme().textAcent)); 
  shadowPaint.setAlphaf(0.35);
  shadowPaint.setMaskFilter(
    ck.MaskFilter.MakeBlur(ck.BlurStyle.Normal, 6, true)
  );

  const bgPaint = new ck.Paint();
  bgPaint.setColor(ck.parseColorString(appTheme().background));
  bgPaint.setStyle(ck.PaintStyle.Fill);
  bgPaint.setAntiAlias(true);

  const borderPaint = new ck.Paint();
  borderPaint.setColor(ck.parseColorString(appTheme().textAcent));
  borderPaint.setStyle(ck.PaintStyle.Stroke);
  borderPaint.setStrokeWidth(1.5);
  borderPaint.setAntiAlias(true);

  const textPaint = new ck.Paint();
  textPaint.setColor(ck.parseColorString(appTheme().text));
  textPaint.setAntiAlias(true);

  // 5. Renderizado en capas
  canvas.drawRRect(rrect, shadowPaint);
  canvas.drawRRect(rrect, bgPaint);
  canvas.drawRRect(rrect, borderPaint);

  // Centrado geométrico exacto usando la línea base y la métrica de la fuente
  const textX = center.x - textWidth / 2;
  const textY = center.y - (metrics.ascent + metrics.descent) / 2;

  canvas.drawText(result, textX, textY, textPaint, font);

  // 6. Liberación de memoria en Wasm
  font.delete();
  shadowPaint.delete();
  bgPaint.delete();
  borderPaint.delete();
  textPaint.delete();
};


export const drawSelectionRect = () => {

    if(!nodusCanvas.canDraw()) return;

    const CK = nodusCanvas.getCK();
    const canvas = nodusCanvas.getCanvas();
    const rect = CK.RRectXY(CK.LTRBRect(selectionRect.x0, selectionRect.y0, selectionRect.x1, selectionRect.y1), 0, 0);

    const fillPaint = getPaint(CK, "selection_fill", (p) => p.setAntiAlias(true));
    fillPaint.setColor(CK.parseColorString(appTheme().selectionRect));
    canvas.drawRRect(rect, fillPaint);

    const strokePaint = getPaint(CK, "selection_stroke", (p) => {
        p.setStyle(CK.PaintStyle.Stroke);
        p.setStrokeWidth(1);
        p.setAntiAlias(true);
    });
    strokePaint.setColor(CK.parseColorString(appTheme().selectionBorder));
    canvas.drawRRect(rect, strokePaint);
};

export const drawConnectionPoint = (CK: CanvasKit, point: {x: number, y: number}, color: string = appTheme().dots, exportCanvas?: Canvas) => {

    if(!nodusCanvas.canDraw() && !exportCanvas) return;

    const canvas = exportCanvas || nodusCanvas.getCanvas();

    const fillPaint = getPaint(CK, `point_fill_${color}`, (p) => p.setStyle(CK.PaintStyle.Fill));
    fillPaint.setColor(CK.parseColorString(color));
    canvas.drawCircle(point.x, point.y, 5 / nodusCanvas.camera.zoom(), fillPaint);

    const strokePaint = getPaint(CK, "point_stroke", (p) => {
        p.setStyle(CK.PaintStyle.Stroke);
        p.setStrokeWidth(1 / nodusCanvas.camera.zoom());
    });
    strokePaint.setColor(CK.parseColorString(appTheme().dotsBorder));
    canvas.drawCircle(point.x, point.y, 5 / nodusCanvas.camera.zoom(), strokePaint);
};

export const exportDiagramAsPng = async (_scale?: any) => {

    let scale = 0;

    try {
        scale = parseInt(_scale || 1);
    } catch (e){
        showToast(`Parametro de escala ${_scale} invalido`, ToastType.ERROR);
        return;
    }

    if(!scale || scale === null){
        showToast(`Parametro de escala ${_scale} invalido`, ToastType.ERROR);
        return;
    }

    if(scale > 10){
        showToast(`Parametro de escala ${_scale} debe ser menor o igual a 10`, ToastType.ERROR);
        return;
    }

    const toastId = showToast("Preparing for export...", ToastType.PROCESSING);
    const bounds = calculateDiagramBounds(nodes);
    const CK = nodusCanvas.getCK();
    const realScale = scale || 1;
    const surfaceWidth = bounds.width * realScale;
    const surfaceHeight = bounds.height * realScale;

    console.log(`Exporting with scale factor ${realScale} (${surfaceWidth}x${surfaceHeight})`);

    const sufrace = CK.MakeSurface(surfaceWidth, surfaceHeight);
    if(!sufrace){
        removeToast(toastId);
        showToast("Error creating rendering surface", ToastType.ERROR);
        return;
    }

    const canvas = sufrace.getCanvas();
    canvas.clear((userData.currentProjectProperties as any).backgroundColor ? CK.parseColorString((userData.currentProjectProperties as any).backgroundColor) : CK.TRANSPARENT);
    canvas.scale(realScale, realScale);
    canvas.translate(-bounds.x, -bounds.y);

    nodes.filter(node => node.lock).forEach(node => {
        const pluginTexture = nodusPluginManager.getNodeRenderFrame(node.id, node.width, node.height);
        if(pluginTexture !== null){
            canvas.save();
            const nodePath = getNodePath(CK, node);
            canvas.clipPath(nodePath, CK.ClipOp.Intersect, true);
            canvas.drawImageRect(
                pluginTexture,
                CK.XYWHRect(0, 0, pluginTexture.width(), pluginTexture.height()),
                CK.XYWHRect(node.x, node.y, node.width, node.height),
                nodusCanvas.standardPaint
            );

            canvas.restore();
            drawNodeOpcionalText(CK, node, canvas);
        } else {
            drawNode(CK, node, canvas);
            drawNodeText(CK, node, nodusCanvas.getFont(), canvas);
        }
    });

    connections.forEach(conn => {
        const fromNode = getNode(conn.from);
        const toNode = getNode(conn.to);
        if(fromNode && toNode){
            drawConnection(CK, fromNode, toNode, conn, canvas);
        }
    });

    nodes.filter(node => !node.lock).forEach(node => {
        const pluginTexture = nodusPluginManager.getNodeRenderFrame(node.id, node.width, node.height);
        if(pluginTexture !== null){
            canvas.save();
            const nodePath = getNodePath(CK, node);
            canvas.clipPath(nodePath, CK.ClipOp.Intersect, true);
            canvas.drawImageRect(
                pluginTexture,
                CK.XYWHRect(0, 0, pluginTexture.width(), pluginTexture.height()),
                CK.XYWHRect(node.x, node.y, node.width, node.height),
                nodusCanvas.standardPaint
            );

            canvas.restore();
            drawNodeOpcionalText(CK, node, canvas);
        } else {
            drawNode(CK, node, canvas);
            drawNodeText(CK, node, nodusCanvas.getFont(), canvas);
        }
    });
    
    sufrace.flush();
    const image = sufrace.makeImageSnapshot();
    const pngBytes = image.encodeToBytes();

    const filePath = await save({
        filters: [{ name: 'Image', extensions: ['png'] }],
        defaultPath: `${userData.currentProjectName}_scale(${scale})_nodus_flow.png`
    });

    if(filePath && pngBytes){
        try {
            await writeFile(filePath, pngBytes);
            removeToast(toastId);
            showToast("Saved PNG!", ToastType.SUCCES);
        } catch (error) {
            removeToast(toastId);
            showToast(`Error saving: ${error}`, ToastType.ERROR);
        }
    } else {
        removeToast(toastId);
    }

    image.delete();
    sufrace.delete();
};

export const exportDiagramAsSVG = async () => {

    const toastId = showToast("Generando SVG...", ToastType.PROCESSING);

    await new Promise(resolve => setTimeout(resolve, 50));

    try{

        const bounds = calculateDiagramBounds([...nodes]);
        const margin = 50;
        const width = bounds.width + margin*2;
        const height = bounds.height + margin*2;
        const bgColor = (userData.currentProjectProperties as any)?.backgroundColor || appTheme().background;

        let svg = `<svg xmlns="http://www.w3.org/2000/svg" 
            viewBox="0 0 ${width} ${height}" 
            width="${width}" 
            height="${height}"
            style="background-color: ${bgColor}; font-family: 'Inter', sans-serif;"
            >`;

        const nodesNormalize = [...nodes].map(node => ({
            ...node,
            "x": node.x - bounds.x + margin,
            "y": node.y - bounds.y + margin
        }))

        const getNormalizedNode = (id: string) => {
            return nodesNormalize.find(n => n.id === id);
        };
        
        // ----- 2. DIBUJAR NODOS (BLOQUEADOS) -----
        nodesNormalize.filter(node => node.lock).forEach(node => {
            svg += drawNodeSvg(node);
        });

        [...connections].forEach(conn => {
            const fromNode = getNormalizedNode(conn.from);
            const toNode = getNormalizedNode(conn.to);

            if(!fromNode || !toNode) return;

            const pathData = getConnectionPathData(fromNode, toNode, conn);
            const d = getSVGPathFromConnectionData(pathData);

            const color = conn.properties?.color || fromNode.color;
            const thickness = conn.properties?.thickness || 2;
            const dashed = conn.properties?.dashed ? `stroke-dasharray="8,4"` : '';

            const opacity = 1;

            svg += `
                <path d="${d}" 
                    stroke="${color}" 
                    stroke-width="${thickness + 2}" 
                    fill="none" 
                    opacity="0.2"
                    ${dashed}
                />
                <path d="${d}" 
                    stroke="${color}" 
                    stroke-width="${thickness}" 
                    fill="none" 
                    opacity="${opacity}"
                    ${dashed}
                />
            `;

            if (conn.properties?.label) {
                const { start, end } = pathData;
                const cx = (start.x + end.x) / 2 + margin;
                const cy = (start.y + end.y) / 2 + margin;
                const labelColor = conn.properties?.labelColor || appTheme().text;
                const fontSize = conn.properties?.fontSize || 14;
                const labelPosition = conn.properties?.labelPosition || 5;
                
                svg += `
                    <text x="${cx}" y="${cy - labelPosition}" 
                        fill="${labelColor}" 
                        font-size="${fontSize}" 
                        text-anchor="middle" 
                        font-family="Inter, sans-serif"
                    >${conn.properties.label}</text>
                `;
            }
        });

        
        // ----- 3. DIBUJAR NODOS (NO BLOQUEADOS) -----
        nodesNormalize.filter(node => !node.lock).forEach(node => {
            svg += drawNodeSvg(node);
        });
        
        svg += `</svg>`;

        // Descargar
        const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${userData.currentProjectName || 'nodus_flow'}_diagram.svg`;
        link.click();
        URL.revokeObjectURL(url);
        
        removeToast(toastId);
        showToast(`SVG exportado! (${nodes.length} nodos, ${connections.length} conexiones)`, ToastType.SUCCES);
        
    } catch (error) {
        removeToast(toastId);
        console.error("SVG Export error:", error);
        showToast(`Error al exportar SVG: ${error}`, ToastType.ERROR);
    }

}

// ----- FUNCIÓN AUXILIAR PARA DIBUJAR NODO EN SVG -----
function drawNodeSvg(node: Node): string {
    const x = node.x;
    const y = node.y;
    const w = node.width;
    const h = node.height;
    const color = node.color;
    const opacity = node.opacity || 1;
    const radius = node.radius || 8;
    const title = node.title || "";
    const fontSize = node.properties?.fontSize || 15;
    const textColor = obtenerColorTexto(color);
    
    let shape = '';
    const style = node.style || 1;
    
    // Borde con estilo (dashed, double, etc.)
    const borderWidth = node.properties?.borderWidth || 2;
    const dashedBorder = node.properties?.dashedBorder;
    const doubleBorder = node.properties?.doubleBorder;
    
    // Cuerpo del nodo
    if (style === 2) {
        // Elipse
        shape = `<ellipse cx="${x + w/2}" cy="${y + h/2}" rx="${w/2}" ry="${h/2}" 
            fill="${color}" opacity="${opacity}"/>`;
    } else if (style === 3) {
        // Diamante
        shape = `<polygon points="${x + w/2},${y} ${x + w},${y + h/2} ${x + w/2},${y + h} ${x},${y + h/2}" 
            fill="${color}" opacity="${opacity}"/>`;
    } else {
        // Rectángulo redondeado (default)
        shape = `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" ry="${radius}" 
            fill="${color}" opacity="${opacity}"/>`;
    }
    
    let result = shape;
    
    // Borde punteado (dashedBorder)
    if (dashedBorder) {
        const dash = parseInt(dashedBorder) || 3;
        // Dibujar un borde punteado encima
        if (style === 1) {
            result += `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${radius}" ry="${radius}" 
                fill="none" stroke="${color}" stroke-width="${borderWidth + 1}" 
                stroke-dasharray="${dash},${dash}" opacity="${opacity}"/>`;
        } else if (style === 2) {
            result += `<ellipse cx="${x + w/2}" cy="${y + h/2}" rx="${w/2}" ry="${h/2}" 
                fill="none" stroke="${color}" stroke-width="${borderWidth + 1}" 
                stroke-dasharray="${dash},${dash}" opacity="${opacity}"/>`;
        }
    }
    
    // Doble borde
    if (doubleBorder && !dashedBorder) {
        if (style === 1) {
            result += `<rect x="${x - 6}" y="${y - 6}" width="${w + 12}" height="${h + 12}" 
                rx="${radius + 6}" ry="${radius + 6}" 
                fill="none" stroke="${color}" stroke-width="3" opacity="${opacity}"/>`;
        } else if (style === 2) {
            result += `<ellipse cx="${x + w/2}" cy="${y + h/2}" rx="${w/2 + 6}" ry="${h/2 + 6}" 
                fill="none" stroke="${color}" stroke-width="3" opacity="${opacity}"/>`;
        }
    }
    
    const textMaxWidth = w - 20; // 10px de padding a cada lado
    
    if (title) {
        const textY = y + (h / 2);
        
        result += renderTextToSvg(
            title,
            x + w / 2,        // <-- Centro del nodo
            textY,            // <-- Centro vertical del nodo
            textMaxWidth,
            fontSize,
            textColor,
            "center",         // <-- Centrado horizontal
            "Inter, sans-serif",
            node.properties?.underline ? 'text-decoration="underline"' : ''
        );
    }
    
    // ----- TEXTOS OPCIONALES -----
    
    // Text Above: centrado sobre el nodo
    if (node.properties?.textAbove) {
        const aboveFontSize = node.properties.textAboveFontSize || 12;
        const aboveColor = node.properties.textAboveColor || color;
        const aboveMaxWidth = w;
        const aboveLayout = estimateTextLayout(node.properties.textAbove, aboveMaxWidth, aboveFontSize);
        const aboveHeight = aboveLayout.height || aboveFontSize;
        const aboveY = y - 8 - aboveHeight / 2;  // Centrado verticalmente sobre el nodo
        
        result += renderTextToSvg(
            node.properties.textAbove,
            x + w / 2,        // <-- Centro del nodo
            aboveY,           // <-- Centro vertical del texto
            aboveMaxWidth,
            aboveFontSize,
            aboveColor,
            "center"          // <-- Centrado horizontal
        );
    }
    
    // Text Below: centrado bajo el nodo
    if (node.properties?.textBelow) {
        const belowFontSize = node.properties.textBelowFontSize || 12;
        const belowColor = node.properties.textBelowColor || color;
        const belowMaxWidth = w;
        const belowLayout = estimateTextLayout(node.properties.textBelow, belowMaxWidth, belowFontSize);
        const belowHeight = belowLayout.height || belowFontSize;
        const belowY = y + h + 8 + belowHeight / 2;  // Centrado verticalmente bajo el nodo
        
        result += renderTextToSvg(
            node.properties.textBelow,
            x + w / 2,        // <-- Centro del nodo
            belowY,           // <-- Centro vertical del texto
            belowMaxWidth,
            belowFontSize,
            belowColor,
            "center"          // <-- Centrado horizontal
        );
    }
    
    // Text Left: alineado a la derecha, centrado verticalmente
    if (node.properties?.textLeft) {
        const leftFontSize = node.properties.textLeftFontSize || 12;
        const leftColor = node.properties.textLeftColor || color;
        const leftMaxWidth = 200;
        const leftX = x - 8;                    // <-- Borde derecho del texto (text-anchor="end")
        const leftY = y + h / 2;                // <-- Centro vertical del nodo
        
        result += renderTextToSvg(
            node.properties.textLeft,
            leftX,            // <-- Borde derecho del texto
            leftY,            // <-- Centro vertical
            leftMaxWidth,
            leftFontSize,
            leftColor,
            "right"           // <-- Alineado a la derecha (text-anchor="end")
        );
    }
    
    // Text Right: alineado a la izquierda, centrado verticalmente
    if (node.properties?.textRight) {
        const rightFontSize = node.properties.textRightFontSize || 12;
        const rightColor = node.properties.textRightColor || color;
        const rightMaxWidth = 200;
        const rightX = x + w + 8;               // <-- Borde izquierdo del texto (text-anchor="start")
        const rightY = y + h / 2;               // <-- Centro vertical del nodo
        
        result += renderTextToSvg(
            node.properties.textRight,
            rightX,           // <-- Borde izquierdo del texto
            rightY,           // <-- Centro vertical
            rightMaxWidth,
            rightFontSize,
            rightColor,
            "left"            // <-- Alineado a la izquierda (text-anchor="start")
        );
    }
    
    // ----- MEMBERSHIPS (E/R) - Versión mejorada -----
    if (node.properties?.disjointMembership) {
        const cx = node.x + node.width / 2;
        const bottomY = node.y + node.height;
        const arcStartX = node.x - 60;
        const arcEndX = node.x + node.width + 60;
        
        // Arco semicircular
        result += `
            <path d="M ${arcStartX} ${bottomY + 40} 
                Q ${cx} ${bottomY + 100} ${arcEndX} ${bottomY + 40}" 
                fill="none" 
                stroke="${color}" 
                stroke-width="2"
            />
        `;
    }

    if (node.properties?.overlappingMembership) {
        const bottomY = node.y + node.height;
        const lineStartX = node.x - 60;
        const lineEndX = node.x + node.width + 60;
        
        // Línea punteada horizontal
        result += `
            <line x1="${lineStartX}" y1="${bottomY + 40}" 
                x2="${lineEndX}" y2="${bottomY + 40}" 
                stroke="${color}" 
                stroke-width="2.5" 
                stroke-dasharray="6,4"
            />
        `;
    }

    return result;
}