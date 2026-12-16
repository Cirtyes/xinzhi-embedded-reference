/* HIL controller example. Call hil_line on each complete LF-terminated line.
   No peripheral, PWM or motor writes. One MCU, one session. C99 + standard libc.
   In a host test compile with -DHIL_HOST. Feed serial data only to the simulator. */
#include <stdlib.h>
#include <stdio.h>
#include <stdint.h>
#include <string.h>
#include <errno.h>
#include "tracker.h"
static unsigned check(const char *s){unsigned n=0;while(*s)n^=(unsigned char)*s++;return n;}
static int milli(float f){return (int)(f*1000+(f<0?-.5f:.5f));}
int hil_line(char *line,char *out,size_t size){
    static Tracker t;
    static long previous=-1;
    static Command last;
    char *tail=strchr(line,'*'), *end;
    Spot spots[16];long a[63];int n=0;
    if (!tail || strncmp(line,"S,",2) || strcspn(tail+1,"\r\n")!=2) return 0;
    *tail=0;
    if (strtoul(tail+1,&end,16)!=check(line) || end!=tail+3) return 0;
    for(char *p=line+2;;p=end+1){
        if(n>=63)return 0;
        errno=0;a[n++]=strtol(p,&end,10);
        if(errno||end==p)return 0;
        if(!*end)break;
        if(*end!=',')return 0;
    }
    if(n<15 || a[14]<0 || a[14]>16 || n!=15+3*a[14] || a[1]<0 || a[1]>60000 || a[0]<1 || a[4]<0 || a[4]>2000 || a[5]<0 || a[5]>9000)return 0;
    if(a[1]==0){t.blind_m=0;previous=-1;}
    if(a[1]!=previous){
        if(previous>=0 && a[1]!=previous+1)return 0;
        for(int i=0;i<a[14];i++)spots[i]=(Spot){a[15+3*i]*.01f,a[16+3*i]*.01f,(float)a[17+3*i]};
        last=a[2]<0?(Command){0,0,0}:track_beacon(&t,spots,(int)a[14],a[3]*1e-6f,a[4]*.001f,a[5]*.001f);
        previous=a[1];
    }
    int len=snprintf(out,size,"C,%ld,%d,%d",a[0],milli(last.speed_m_s),milli(last.yaw_rad_s));
    if(len<0 || (size_t)len+5>size)return 0;
    snprintf(out+len,size-len,"*%02x\n",check(out));return len+4;
}
#ifdef HIL_HOST
int main(void){char line[512],out[80];while(fgets(line,sizeof line,stdin)){
    if(hil_line(line,out,sizeof out)){fputs(out,stdout);fflush(stdout);}
}return 0;}
#endif
