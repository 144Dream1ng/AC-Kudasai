using System;
using System.IO;
using System.Collections.Generic;
using System.Diagnostics;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Text;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Markup;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Linq;

class Manager {
 static string root=AppDomain.CurrentDomain.BaseDirectory;
 static string app=Path.Combine(root,"app"),data=Path.Combine(root,"data");
 static Window win;
 static Process child;
 static string host="127.0.0.1",pass="",err="";
 static string url {get{return "http://"+host+":4173";}}
 static bool smoke;
 static string classPin="";
 static TextBlock T(string n){return (TextBlock)win.FindName(n);}
 static Button B(string n){return (Button)win.FindName(n);}
 static Image QR {get{return (Image)win.FindName("Qr");}}
 static void Info(string s){T("Info").Text=s;}
 static void Later(Action a){if(!win.Dispatcher.HasShutdownStarted)win.Dispatcher.BeginInvoke(a);}
 static void Controls(bool on){
 foreach(string n in new[]{"Copy","Export","Password","Student","Teacher"})B(n).IsEnabled=on;
 B("Power").Content=child!=null?"서버 종료":"서버 시작";
 B("Refresh").IsEnabled=B("Network").IsEnabled=child==null;
 T("Status").Text=on?"●  서버 실행 중":child!=null?"●  시작 중":"●  서버 꺼짐";
 T("Status").Foreground=new SolidColorBrush(on?Color.FromRgb(110,231,191):Color.FromRgb(255,162,199));
 if(!on){
 pass="";QR.Source=null;T("Hint").Visibility=Visibility.Visible;
 T("Pin").Text="수업 암호   —"; T("Phase").Text="수업 대기";T("Count").Text="접속  0명";
 }}
 static void Select(string ip,string name){
 host=ip;T("Adapter").Text="▾   "+name;T("Address").Text=url;
 Info(host=="127.0.0.1"?"내 PC 전용입니다. 수업할 때는 유선 LAN 또는 Wi-Fi를 선택하세요.":"학생과 연결된 네트워크인지 확인한 뒤 서버를 시작하세요.");
 }
 static void Refresh(){
 var menu=new ContextMenu();B("Network").ContextMenu=menu;
 var choices=new List<Tuple<int,string,string>>();
 foreach(var net in NetworkInterface.GetAllNetworkInterfaces()){
 if(net.OperationalStatus!=OperationalStatus.Up||net.NetworkInterfaceType==NetworkInterfaceType.Loopback)continue;
 var p=net.GetIPProperties();
 bool preferred=p.GatewayAddresses.Any(g=>g.Address.AddressFamily==AddressFamily.InterNetwork);
 foreach(var ip in p.UnicastAddresses){
 string a=ip.Address.ToString();
 if(ip.Address.AddressFamily!=AddressFamily.InterNetwork||!(a.StartsWith("10.")||a.StartsWith("192.168.")||(a.StartsWith("172.")&&ip.Address.GetAddressBytes()[1]>=16&&ip.Address.GetAddressBytes()[1]<=31)))continue;
 string type=net.NetworkInterfaceType==NetworkInterfaceType.Wireless80211?"Wi-Fi":"LAN";
 choices.Add(Tuple.Create(preferred?0:2,a,type+"  ·  "+net.Name+"  /  "+a));
 }}
 choices.Add(Tuple.Create(1,"127.0.0.1","내 PC 전용  /  127.0.0.1"));
 foreach(var c in choices.OrderBy(a=>a.Item1)){
 var option=new MenuItem{Header=c.Item3,Padding=new Thickness(8)};
 option.Click+=delegate{Select(c.Item2,c.Item3);};
 if(menu.Items.Count==0)Select(c.Item2,c.Item3);
 menu.Items.Add(option);
 }}
 static void Stop(){
 var p=child;if(p==null)return;child=null;
 try{if(!p.HasExited){p.StandardInput.WriteLine("stop");if(!p.WaitForExit(2500))p.Kill();}}
 catch{try{if(!p.HasExited)p.Kill();}catch{}}
 p.Dispose();Controls(false);Info("서버가 종료됐어요. 기록은 data 폴더에 남아 있어요.");
 }
 static void Line(string line){
 var f=line.Split('|');
 if(f[0]=="READY"){
 T("Address").Text=f[4];pass=f[2];classPin=f[1];T("Pin").Text="수업 암호 보기";
 var img=new BitmapImage();img.BeginInit();img.CacheOption=BitmapCacheOption.OnLoad;
 img.StreamSource=new MemoryStream(Convert.FromBase64String(f[3]));img.EndInit();
 QR.Source=img;T("Hint").Visibility=Visibility.Hidden;Controls(true);
 Info(host=="127.0.0.1"?"내 PC 전용입니다. 다른 기기에서는 이 QR을 쓸 수 없어요.":"강사 암호를 복사하고 강사 현황판에서 수업을 시작하세요.");
 if(smoke){
 win.UpdateLayout();
 var page=(FrameworkElement)win.Content;
 var pixels=new RenderTargetBitmap((int)page.ActualWidth,(int)page.ActualHeight,96,96,PixelFormats.Pbgra32);
 pixels.Render(page);
 var png=new PngBitmapEncoder();png.Frames.Add(BitmapFrame.Create(pixels));
 using(var file=File.Create(Path.Combine(data,"preview.png")))png.Save(file);
 child.StandardInput.WriteLine("csv");
 }
 }else if(f[0]=="STATUS"){
 T("Count").Text="접속  "+f[1]+"명";T("Phase").Text=f[2]=="ended"?"수업 종료":f[2]=="paused"?"일시정지":f[2]=="1"?"수업 진행 중":"수업 대기";
 }else if(f[0]=="CSV"){
 Info("수업 기록 저장 완료   "+Path.GetFileName(f[1]));
 if(smoke){File.WriteAllText(Path.Combine(data,"pass.txt"),"ok");win.Close();}
 else Process.Start("explorer.exe","/select,\""+f[1]+"\"");
 }else if(f[0]=="CSVERROR")Info("저장 권한과 남은 용량을 확인하세요.");
 }
 static void Start(){
 try{
 Directory.CreateDirectory(data);err="";
 var info=new ProcessStartInfo(Path.Combine(app,"node.exe"),"server.mjs"){
 WorkingDirectory=app,CreateNoWindow=true,UseShellExecute=false,RedirectStandardInput=true,
 RedirectStandardOutput=true,RedirectStandardError=true,StandardOutputEncoding=Encoding.UTF8,StandardErrorEncoding=Encoding.UTF8};
 var env=info.EnvironmentVariables;
 env.Remove("NODE_OPTIONS");env.Remove("TEACHER_PASSWORD");env.Remove("CLASS_PASSWORD");
 env["HOST"]=host;env["PORT"]=smoke?"0":"4173";env["DATA_DIR"]=data;env["AC_MANAGER"]="1";
 var p=new Process{StartInfo=info,EnableRaisingEvents=true};
 p.OutputDataReceived+=(o,e)=>{if(e.Data!=null)Later(()=>{if(child==p)Line(e.Data);});};
 p.ErrorDataReceived+=(o,e)=>{if(e.Data!=null&&err.Length<4096)err+=e.Data+"\n";};
 p.Exited+=delegate{Later(()=>{if(child!=p)return;child=null;Controls(false);
 Info(err.Contains("EADDRINUSE")?"포트가 사용 중입니다. 이미 실행한 서버를 종료한 뒤 다시 시도하세요.":"서버 실행 실패. 압축을 모두 풀고 폴더 권한을 확인하세요.");
 if(smoke){File.WriteAllText(Path.Combine(data,"error.txt"),err);win.Close();}
 });};
 p.Start();child=p;Controls(false);p.BeginOutputReadLine();p.BeginErrorReadLine();Info("서버 준비 중…");
 }catch(Exception e){Stop();Info(e.Message);if(smoke)win.Close();}
 }
 static void Copy(string text){try{Clipboard.SetText(text);Info("클립보드에 복사했어요.");}catch{Info("다시 복사해 주세요.");}}
 static bool Confirm(){return smoke||child==null||MessageBox.Show("종료하면 학생들의 연결이 끊겨요. 종료할까요?","ACください！",MessageBoxButton.YesNo)==MessageBoxResult.Yes;}
 [STAThread] static void Main(string[] args){
 smoke=args.Length==1&&args[0]=="--smoke";
 try{
 using(var file=File.OpenRead(Path.Combine(app,"window.xaml")))win=(Window)XamlReader.Load(file);
 if(smoke){data=Path.Combine(root,".smoke");win.ShowInTaskbar=false;win.Opacity=0;}
 Controls(false);Refresh();
 T("Pin").Cursor=System.Windows.Input.Cursors.Hand;
 T("Pin").MouseLeftButtonUp+=delegate{if(child!=null&&pass!="")T("Pin").Text=T("Pin").Text=="수업 암호 보기"?"수업 암호   "+classPin:"수업 암호 보기";};
 B("Network").Click+=delegate{B("Network").ContextMenu.PlacementTarget=B("Network");B("Network").ContextMenu.IsOpen=true;};
 B("Refresh").Click+=delegate{Refresh();};
 B("Power").Click+=delegate{if(child==null)Start();else if(Confirm())Stop();};
 B("Teacher").Click+=delegate{Process.Start(url+"/teacher");};
 B("Student").Click+=delegate{Process.Start(url);};
 B("Export").Click+=delegate{if(child!=null&&!child.HasExited)child.StandardInput.WriteLine("csv");};
 B("Copy").Click+=delegate{Copy(url);};B("Password").Click+=delegate{Copy(pass);};
 win.Closing+=(sender,e)=>{if(!Confirm())e.Cancel=true;else Stop();};
 if(smoke)win.ContentRendered+=delegate{if(child==null){Select("127.0.0.1","내 PC 전용");Start();}};
 new Application().Run(win);
 }catch(Exception e){if(smoke)File.WriteAllText(Path.Combine(root,".error.txt"),e.ToString());else MessageBox.Show(e.Message);}
 finally{if(child!=null)Stop();}
 }
}
