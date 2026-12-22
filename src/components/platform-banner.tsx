import type {CSSProperties} from 'react';
export type BannerImage={url:string;width:number;height:number;alt_text:string;slot:string};
export default function PlatformBanner({banner,slot}:{banner?:BannerImage;slot:'play'|'deposit'|'withdraw'|'invite'}){
 return <div className={`platform-banner-image banner-${slot} ${banner?'has-image':''}`} style={banner?{aspectRatio:`${banner.width}/${banner.height}`} as CSSProperties:undefined}>
 {banner?<img src={banner.url} width={banner.width} height={banner.height} alt={banner.alt_text||''} loading="eager" decoding="async" fetchPriority={slot==='play'?'high':'auto'}/>:<div className="banner-art" aria-hidden="true"><span/><span/><span/><i/><i/><i/><b>{slot==='play'?'HEXA NEON':slot==='deposit'?'MAIS POSSIBILIDADES':slot==='withdraw'?'SEU SALDO, SEU CONTROLE':'JOGUE COM SUA TURMA'}</b></div>}
 </div>;
}
