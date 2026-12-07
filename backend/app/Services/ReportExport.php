<?php
namespace App\Services;

use ZipArchive;

class ReportExport
{
    public static function download(string $format, array $rows)
    {
        if ($format==='pdf') return response(self::pdf($rows),200,['Content-Type'=>'application/pdf','Content-Disposition'=>'attachment; filename="laporan-penjualan.pdf"']);
        if ($format==='xlsx') {
            $path=tempnam(sys_get_temp_dir(),'pos-report-');
            try { self::xlsx($path,$rows); } catch (\Throwable $e) { @unlink($path); throw $e; }
            return response()->download($path,'laporan-penjualan.xlsx',['Content-Type'=>'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])->deleteFileAfterSend(true);
        }
        return response()->streamDownload(function() use($rows){ $out=fopen('php://output','w'); foreach($rows as $row) fputcsv($out,array_map(fn($v)=>is_string($v)&&preg_match('/^[=+@\-\t\r]/',$v)?"'".$v:$v,$row),',','"',''); fclose($out); },'laporan-penjualan.csv',['Content-Type'=>'text/csv']);
    }
    private static function pdf(array $rows): string
    {
        $lines=[];
        foreach($rows as $row) {
            $line=implode(' | ',array_map(fn($v)=>(string)$v,$row));
            $line=iconv('UTF-8','Windows-1252//TRANSLIT//IGNORE',$line) ?: '';
            foreach(explode("\n",wordwrap($line,100,"\n",true)) as $l) $lines[]=$l;
        }
        $objects=[1=>'<< /Type /Catalog /Pages 2 0 R >>',3=>'<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>']; $kids=[];
        foreach(array_chunk($lines,46) as $n=>$page) {
            $id=4+2*$n; $streamId=$id+1; $kids[]="$id 0 R";
            $stream="BT /F1 8 Tf 11 TL 30 805 Td\n";
            foreach($page as $line) { $line=str_replace(['\\','(',')',"\r","\n"],['\\\\','\\(','\\)',' ',' '],$line); $stream.="($line) Tj T*\n"; }
            $stream.='ET';
            $objects[$id]="<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents $streamId 0 R >>";
            $objects[$streamId]='<< /Length '.strlen($stream)." >>\nstream\n$stream\nendstream";
        }
        $objects[2]='<< /Type /Pages /Kids ['.implode(' ',$kids).'] /Count '.count($kids).' >>'; ksort($objects);
        $pdf="%PDF-1.4\n"; $offsets=[0]; foreach($objects as $id=>$obj){$offsets[$id]=strlen($pdf);$pdf.="$id 0 obj\n$obj\nendobj\n";}
        $xref=strlen($pdf); $pdf.="xref\n0 ".count($offsets)."\n0000000000 65535 f \n"; foreach(array_slice($offsets,1) as $offset) $pdf.=sprintf("%010d 00000 n \n",$offset);
        return $pdf.'trailer << /Size '.count($offsets)." /Root 1 0 R >>\nstartxref\n$xref\n%%EOF\n";
    }
    private static function xlsx(string $path,array $rows): void
    {
        $zip=new ZipArchive(); if($zip->open($path,ZipArchive::OVERWRITE)!==true) throw new \RuntimeException('Tidak dapat membuat Excel.');
        $zip->addFromString('[Content_Types].xml','<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>');
        $zip->addFromString('_rels/.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
        $zip->addFromString('xl/workbook.xml','<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Laporan" sheetId="1" r:id="rId1"/></sheets></workbook>');
        $zip->addFromString('xl/_rels/workbook.xml.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>');
        $xml='<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>';
        foreach($rows as $i=>$row){ $n=$i+1;$xml.='<row r="'.$n.'">'; foreach($row as $j=>$v){$ref=chr(65+$j).$n; if(is_int($v)||is_float($v)) $xml.='<c r="'.$ref.'"><v>'.$v.'</v></c>'; else $xml.='<c r="'.$ref.'" t="inlineStr"><is><t xml:space="preserve">'.htmlspecialchars((string)$v,ENT_XML1|ENT_QUOTES|ENT_SUBSTITUTE|ENT_DISALLOWED,'UTF-8').'</t></is></c>'; } $xml.='</row>'; }
        $zip->addFromString('xl/worksheets/sheet1.xml',$xml.'</sheetData></worksheet>'); if(!$zip->close()) throw new \RuntimeException('Gagal menyimpan Excel.');
    }
}
