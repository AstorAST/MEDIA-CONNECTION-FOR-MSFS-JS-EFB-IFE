// Add page CSS through the reserved EFB style integration point.
// Add this module to the target EFB source path.
/* NETEASE MUSIC MODULE: self-contained Liquid Glass player. */
// Base URL for Cloud Music API requests and the local playback bridge.
var NM_API = "http://localhost:3001/netease";
var NM_BRIDGE = "http://localhost:3001";
// Formats a duration in seconds as a compact MM:SS player label.
var nmTime = function(v){ if(!isFinite(v)||v<0)return"0:00"; var m=Math.floor(v/60),s=Math.floor(v%60);return m+":"+(s<10?"0":"")+s; };
// Keeps the imported MUSIC_U cookie only within this EFB browser session.
var nmCookie = function(){try{return sessionStorage.getItem("netease_cookie")||"";}catch(e){return"";}};
var nmSetCookie = function(v){try{if(v)sessionStorage.setItem("netease_cookie",v);}catch(e){}};
// Builds a query-string URL for the Cloud Music API and normalizes network failures.
var nmGet = function(path, params){
  params=params||{}; var q=[];
  Object.keys(params).forEach(function(k){if(params[k]!==undefined&&params[k]!==null&&params[k]!=="")q.push(encodeURIComponent(k)+"="+encodeURIComponent(params[k]));});
  return fetch(NM_API+path+(q.length?"?"+q.join("&"):"")).then(function(r){return r.json();}).catch(function(e){throw new Error("Bridge request failed: "+(e&&e.message||e));});
};
// Normalizes songs returned by different Netease endpoints into one shared shape.
var nmSong = function(s){
  if(!s)return null;
  var ar=s.ar||s.artists||[], al=s.al||s.album||{};
  var fee=typeof s.fee==="number"?s.fee:(s.privilege&&typeof s.privilege.fee==="number"?s.privilege.fee:(typeof s.payed==="number"?s.payed:0));
  return {id:s.id,name:s.name||"Unknown song",artist:ar.map(function(a){return a.name;}).join(" / ")||"Unknown artist",artistId:ar[0]&&ar[0].id,album:al.name||"",albumId:al.id,picUrl:al.picUrl||s.picUrl||"",dt:s.dt||s.duration||0,fee:fee,vip:fee===1||fee===4};
};
// Wrap a promise so it always settles within `ms`, even if the underlying fetch() hangs
// forever with no response (which is what used to permanently wedge the auto-next sync -
// see lastAutoSongIdRef/enrichTokenRef usage below).
function withTimeout(p, ms){
  return new Promise(function(resolve, reject){
    var done=false;
    var t=setTimeout(function(){ if(done)return; done=true; reject(new Error("Request timed out")); }, ms);
    p.then(function(v){ if(done)return; done=true; clearTimeout(t); resolve(v); },
           function(e){ if(done)return; done=true; clearTimeout(t); reject(e); });
  });
}
// Parse time-synchronized lyrics into sorted timestamp and text pairs.
var nmLrc = function(text){
  var out=[]; String(text||"").split(/\r?\n/).forEach(function(line){
    var re=/\[(\d+):(\d+(?:\.\d+)?)\]/g,m,txt=line.replace(/\[[^\]]+\]/g,"").trim();
    while((m=re.exec(line)))if(txt)out.push({time:+m[1]*60+ +m[2],text:txt});
  }); return out.sort(function(a,b){return a.time-b.time;});
};

var externalReact = __toESM(require_react());
// Supply the state tuple helper expected by generated React component code.
var _slicedToArray = function(array, count) {
  if (Array.isArray(array)) return array.length >= count ? array.slice(0, count) : array;
  return [array, null];
};
var _slicedToArray = function(array, count) {
  if (Array.isArray(array)) return array.length >= count ? array.slice(0, count) : array;
  return [array, null];
};
// Netease Music player component.
var NeteaseMusic = function NeteaseMusic2(){
  // Short aliases make the generated React-style code easier to read.
  var st=function(v,d){return(0,externalReact.useState)(v)}, cb=externalReact.useCallback, ef=externalReact.useEffect, rf=externalReact.useRef;
  // Controls the active page/sidebar view.
  var _page=st("discover"),page=_page[0],setPage=_page[1];
  // Holds search input and search-result category selection.
  var _q=st(""),keyword=_q[0],setKeyword=_q[1], _type=st("song"),searchType=_type[0],setSearchType=_type[1];
  // Stores list-page data and whether a network operation is in progress.
  var _rows=st([]),rows=_rows[0],setRows=_rows[1], _loading=st(false),loading=_loading[0],setLoading=_loading[1];
  // Tracks the selected track, queue, queue index, and local play state.
  var _song=st(null),song=_song[0],setSong=_song[1], _queue=st([]),queue=_queue[0],setQueue=_queue[1];
  var _idx=st(-1),idx=_idx[0],setIdx=_idx[1], _playing=st(false),playing=_playing[0],setPlaying=_playing[1];
  // Tracks elapsed/duration/volume values for the player controls.
  var _time=st(0),time=_time[0],setTime=_time[1], _dur=st(0),dur=_dur[0],setDur=_dur[1], _vol=st(.8),vol=_vol[0],setVol=_vol[1];
  // Stores synchronized lyrics and the currently highlighted lyric line.
  var _lyrics=st([]),lyrics=_lyrics[0],setLyrics=_lyrics[1], _li=st(-1),li=_li[0],setLi=_li[1];
  // Stores comments and the signed-in Cloud Music profile.
  var _comments=st([]),comments=_comments[0],setComments=_comments[1], _user=st(null),user=_user[0],setUser=_user[1];
  // Stores playlist/artist/album detail data and favorite state.
  var _pls=st([]),pls=_pls[0],setPls=_pls[1], _detail=st(null),detail=_detail[0],setDetail=_detail[1];
  var _liked=st(false),liked=_liked[0],setLiked=_liked[1], _login=st(false),login=_login[0],setLogin=_login[1];
  // Stores sign-in form values and the temporary toast message.
  var _phone=st(""),phone=_phone[0],setPhone=_phone[1], _country=st(""),country=_country[0],setCountry=_country[1], _captcha=st(""),captcha=_captcha[0],setCaptcha=_captcha[1], _toast=st(""),toast=_toast[0],setToast=_toast[1];
  // Controls verification-code countdown and sending/loading states.
  var _cd=st(0),cd=_cd[0],setCd=_cd[1], _sendingCode=st(false),sendingCode=_sendingCode[0],setSendingCode=_sendingCode[1];
  // Controls whether login uses SMS or a pasted cookie.
  var _loginMode=st("phone"),loginMode=_loginMode[0],setLoginMode=_loginMode[1], _importCookie=st(""),importCookie=_importCookie[0],setImportCookie=_importCookie[1];
  // DOM references are used for the lyrics scroller and optional native audio integration.
  var audio=rf(null), lyricBox=rf(null);

  // Shows a short-lived status message without blocking player interaction.
  var tip=cb(function(t){setToast(t);setTimeout(function(){setToast("");},2200);},[]);
  // Refreshes login status and clears stale profile data on a failed check.
  var refresh=cb(function(){
    return nmGet("/login/status").then(function(d){var p=d&&d.data&&d.data.profile;if(p){setUser(p);return p;}setUser(null);return null;}).catch(function(){setUser(null);return null;});
  },[]);
  // On mount, refresh the profile and load the user's first 100 playlists.
  ef(function(){refresh().then(function(p){if(p)nmGet("/user/playlist",{uid:p.userId,limit:100}).then(function(d){setPls(d.playlist||[]);});});},[refresh]);

  // Searches the selected Cloud Music category and maps results to shared row shapes.
  var search=cb(function(t){
    var q=keyword.trim(); if(!q)return; t=t||searchType; setSearchType(t);setLoading(true);setPage("search");
    var type=t==="artist"?100:t==="album"?10:t==="playlist"?1000:1;
    nmGet("/cloudsearch",{keywords:q,type:type,limit:50}).then(function(d){
      var r=d&&d.result||{};
      if(t==="artist")setRows((r.artists||[]).map(function(x){return{id:x.id,name:x.name,picUrl:x.picUrl,type:"artist"};}));
      else if(t==="album")setRows((r.albums||[]).map(function(x){return{id:x.id,name:x.name,picUrl:x.picUrl,artist:x.artist&&x.artist.name,artistId:x.artist&&x.artist.id,type:"album"};}));
      else if(t==="playlist")setRows((r.playlists||[]).map(function(x){return{id:x.id,name:x.name,picUrl:x.coverImgUrl,artist:x.creator&&x.creator.nickname,type:"playlist"};}));
      else setRows((r.songs||[]).map(nmSong).filter(Boolean));
      setLoading(false);
    }).catch(function(){setLoading(false);tip("Search failed. Make sure the Cloud Music API service is running.");});
  },[keyword,searchType,tip]);

  // Fetches one song's full metadata for detail/cover/artist/album enrichment.
  var detailSong=cb(function(id){return nmGet("/song/detail",{ids:id}).then(function(d){return nmSong(d&&d.songs&&d.songs[0]);});},[]);
  // Sends GET requests to the local bridge and optionally adds URL parameters.
  var bridgeGet=function(path,params){
    params=params||{};var q=[];Object.keys(params).forEach(function(k){if(params[k]!==undefined&&params[k]!==null&&params[k]!=="")q.push(encodeURIComponent(k)+"="+encodeURIComponent(params[k]));});
    return fetch(NM_BRIDGE+path+(q.length?"?"+q.join("&"):"")).then(function(r){return r.json();});
  };
  // Sends JSON POST requests to the local bridge.
  var bridgePost=function(path,body){
    return fetch(NM_BRIDGE+path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body||{})}).then(function(r){return r.json();});
  };
  // Keeps the local bridge queue in sync with the React queue and active index.
  var syncQueueToBridge=function(list,n){
    bridgePost("/queue",{playlist:list.map(function(x){return{id:x.id,name:x.name,dt:x.dt};}),currentIndex:n}).catch(function(){});
  };
  // Loads metadata, lyrics, comments, and starts bridge playback for a track.
  var loadSongData=cb(function(s,list,n){
    if(!s||!s.id)return;
    if(list){var q=(list||[]).map(nmSong).filter(Boolean);setQueue(q);setIdx(typeof n==="number"?n:-1);syncQueueToBridge(q,typeof n==="number"?n:-1);}
    detailSong(s.id).then(function(full){
      full=full||nmSong(s);setSong(full);setPage("song");setLoading(true);
      return Promise.all([nmGet("/lyric",{id:full.id}),nmGet("/comment/music",{id:full.id,limit:50}),bridgeGet("/play",{id:full.id,name:full.name,duration:Math.round((full.dt||0)/1000)})])
        .then(function(a){
          setLyrics(nmLrc(a[0]&&a[0].lrc&&a[0].lrc.lyric));setComments(a[1]&&a[1].comments||[]);
          if(!(a[2]&&a[2].success))throw Error((a[2]&&a[2].message)||"The player could not start playback");
          setDur(Number(full.dt||0)/1000);setTime(0);setPlaying(true);setLoading(false);
        }).catch(function(e){setPlaying(false);setLoading(false);tip(e.message||"Playback failed");});
    });
  },[detailSong,tip]);

  // Sets the queue/index and starts the requested track if the list is valid.
  var playAt=cb(function(list,n){list=(list||[]).map(nmSong).filter(Boolean);if(!list.length)return;n=Math.max(0,Math.min(n,list.length-1));setQueue(list);setIdx(n);syncQueueToBridge(list,n);loadSongData(list[n]);},[loadSongData]);
  // Advances or reverses by one track, wrapping around the queue boundaries.
  var next=function(step){if(!queue.length)return;var n=idx+(step||1);if(n>=queue.length)n=0;if(n<0)n=queue.length-1;playAt(queue,n);};
  // Toggles bridge playback and mirrors success into the UI state.
  var toggle=function(){
    if(!song)return;
    bridgeGet(playing?"/pause":"/resume",{id:song.id}).then(function(d){if(d&&d.success)setPlaying(!playing);else tip((d&&d.message)||"Player action failed");}).catch(function(){tip("Player connection failed");});
  };
  // Converts a progress-bar click coordinate into playback position and seeks.
  var seek=function(e){
    if(!song||!dur)return;var r=e.currentTarget.getBoundingClientRect();var pos=Math.max(0,Math.min(dur,(e.clientX-r.left)/r.width*dur));
    bridgeGet("/seek",{position:pos}).then(function(d){if(d&&d.success){setTime(pos);setPlaying(true);}else tip("Could not seek playback");}).catch(function(){tip("Player connection failed");});
  };
  // Adds/removes the current song from favorites after verifying login.
  var like=function(){
    if(!song)return;if(!user){setLogin(true);return;}
    nmGet("/like",{id:song.id,like:!liked}).then(function(d){if(d&&d.code===200){setLiked(!liked);tip(!liked?"Added to favorites":"Removed from favorites");}});
  };
  // Loads a playlist and its track list.
  var openPlaylist=function(id){
    setSearchType("song");setPage("playlist");setLoading(true);
    nmGet("/playlist/detail",{id:id}).then(function(d){setDetail(d.playlist||{});return nmGet("/playlist/track/all",{id:id,limit:200,offset:0});})
      .then(function(d){setRows((d&&d.songs||[]).map(nmSong).filter(Boolean));setLoading(false);})
      .catch(function(){setLoading(false);tip("PlaylistLoad failed");});
  };
  // Loads artist metadata and the artist's top songs.
  var openArtist=function(id){
    setSearchType("song");setPage("artist");setLoading(true);
    Promise.all([nmGet("/artist/detail",{id:id}),nmGet("/artist/top/song",{id:id})]).then(function(a){
      setDetail(a[0]&&a[0].data||{});setRows((a[1]&&a[1].songs||[]).map(nmSong).filter(Boolean));setLoading(false);
    }).catch(function(){setLoading(false);tip("ArtistLoad failed");});
  };
  // Loads album metadata and track list.
  var openAlbum=function(id){
    setSearchType("song");setPage("album");setLoading(true);nmGet("/album",{id:id}).then(function(d){setDetail(d&&d.album||{});setRows((d&&d.songs||[]).map(nmSong).filter(Boolean));setLoading(false);}).catch(function(){setLoading(false);tip("AlbumLoad failed");});
  };
  // Loads the user's liked-song IDs and resolves them into full song rows.
  var likedList=function(){
    setSearchType("song");if(!user){setLogin(true);return;}setPage("liked");setLoading(true);
    nmGet("/likelist",{uid:user.userId}).then(function(d){var ids=(d&&d.ids||[]).slice(0,100);return ids.length?nmGet("/song/detail",{ids:ids.join(",")}):{songs:[]};})
      .then(function(d){setRows((d.songs||[]).map(nmSong).filter(Boolean));setLoading(false);});
  };
  // Loads recent play history for the signed-in user.
  var history=function(){
    setSearchType("song");if(!user){setLogin(true);return;}setPage("history");setLoading(true);
    nmGet("/user/record",{uid:user.userId,type:0}).then(function(d){setRows((d.allData||[]).map(function(x){return nmSong(x.song||x.data||x);}).filter(Boolean));setLoading(false);});
  };
  // Sends an SMS verification code while preventing duplicate sends/countdown resets.
  var sendCaptcha=function(){
    if(!phone){tip("Enter a phone number");return;}
    if(cd>0||sendingCode)return;
    setSendingCode(true);
    var p={phone:phone};if(country)p.ctcode=country;
    nmGet("/captcha/sent",p).then(function(d){
      if(d&&d.code===200){tip("Verification code sent");setCd(60);}
      else tip((d&&d.message)||"Failed to send verification code");
    }).catch(function(){tip("Failed to send verification code. Check the network.");}).finally(function(){setSendingCode(false);});
  };
  // Decrements the verification-code resend countdown once per second.
  ef(function(){
    if(cd<=0)return;
    var timer=setInterval(function(){setCd(function(c){return c>1?c-1:0;});},1000);
    return function(){clearInterval(timer);};
  },[cd>0]);
  // Signs in with the entered phone/country code and verification code.
  var doLogin=function(){
    if(!phone){tip("Enter a phone number");return;}
    if(!captcha){tip("Enter the verification code or send one first");return;}
    var params={phone:phone,captcha:captcha};if(country)params.countrycode=country;
    setLoading(true);nmGet("/login/cellphone",params).then(function(d){
      if(!(d&&d.code===200))throw Error((d&&d.message)||"Sign-in failed");
      return refresh();
    }).then(function(p){
      if(!p)throw Error("Could not confirm sign-in status. Try again later.");
      setLogin(false);setCaptcha("");
      return nmGet("/user/playlist",{uid:p.userId,limit:100}).then(function(x){setPls(x.playlist||[]);});
    }).then(function(){tip("Sign-in successful");}).catch(function(e){tip(e.message||"Sign-in failed");}).finally(function(){setLoading(false);});
  };
  // Signs out both the Cloud Music API session and local bridge cookie state.
  var logout=function(){
    nmGet("/logout").finally(function(){
      bridgeGet("/netease-cookie/clear").catch(function(){});
      try{sessionStorage.removeItem("netease_cookie");}catch(e){}
      setUser(null);setPls([]);tip("Signed out");
    });
  };
  // Validates and imports a full browser cookie instead of SMS login.
  var doImportCookie=function(){
    var c=importCookie.trim();
    if(!c){tip("Paste a Cookie that includes MUSIC_U");return;}
    if(c.indexOf("MUSIC_U")===-1){tip("MUSIC_U was not found in the Cookie. Check that it is complete.");return;}
    setLoading(true);
    bridgePost("/netease-cookie/import",{cookie:c}).then(function(d){
      if(!(d&&d.success))throw Error((d&&d.message)||"Import failed");
      return refresh();
    }).then(function(p){
      if(!p)throw Error("The Cookie is invalid or expired");
      setLogin(false);setImportCookie("");
      return nmGet("/user/playlist",{uid:p.userId,limit:100}).then(function(x){setPls(x.playlist||[]);});
    }).then(function(){tip("Sign-in successful");}).catch(function(e){tip(e.message||"Import failed");}).finally(function(){setLoading(false);});
  };

  ef(function(){
    // Debounce volume updates so rapid slider input does not flood the bridge.
    var t=setTimeout(function(){bridgeGet("/volume",{value:vol}).catch(function(){});},250);
    return function(){clearTimeout(t);};
  },[vol]);
  // lastAutoSongIdRef records which songId has already been *applied to the page* (whether
  // via this auto-sync path or a manual play). It is updated synchronously the instant a
  // change is detected - unlike the old boolean "busy" flag, it is never left "stuck" by a
  // slow/hung network call, so every single bridge-side auto-advance is guaranteed to be
  // picked up, not just the first one.
  var lastAutoSongIdRef=rf(null);
  // enrichTokenRef guards against a slow/late detail-lyric-comment fetch for an OLD song
  // overwriting the page after a NEWER auto-advance has already been applied.
  var enrichTokenRef=rf(0);
  ef(function(){ lastAutoSongIdRef.current = song ? String(song.id) : null; },[song]);
  // Poll bridge status to mirror playback state and detect automatic queue advances.
  ef(function(){
    var timer=setInterval(function(){bridgeGet("/status").then(function(d){
      if(!d||!d.success)return;
      setPlaying(!!d.isPlaying);setTime(Number(d.currentTime)||0);
      if(Number(d.duration)>0)setDur(Number(d.duration));
      var ct=Number(d.currentTime)||0,n=-1;for(var i=0;i<lyrics.length;i++){if(lyrics[i].time<=ct)n=i;else break;}setLi(n);
      // The bridge auto-advances to the next queued track on its own when a song finishes
      // playing. Detect that here (songId no longer matches what the page has last applied)
      // and pull the new track's detail/lyrics/comments so the page follows along
      // automatically, the same way it already does for a manual next()/previous() click.
      //
      // Bug fix: this used to be gated on a boolean ref that was only cleared once the
      // /song/detail + /lyric + /comment calls all settled. Those are plain fetch() calls
      // with no timeout, so a single hung/never-responding request (easy to hit right as WMP
      // is being relaunched for the next track) left that flag stuck "busy" forever - after
      // that, EVERY subsequent auto-advance was silently ignored and the song name/progress
      // bar stopped updating for good, even though playback kept advancing normally. Manual
      // next/previous worked because they don't go through this flag at all.
      // Fix: detection now only depends on lastAutoSongIdRef, which is set synchronously and
      // can never get "stuck"; a separate token + fetch timeout keeps slow enrichment calls
      // from blocking or clobbering later auto-advances.
      if(d.songId!=null&&String(d.songId)!==String(lastAutoSongIdRef.current)){
        lastAutoSongIdRef.current=String(d.songId);
        var myToken=++enrichTokenRef.current;
        if(Array.isArray(d.playlist)&&d.playlist.length){var q=d.playlist.map(nmSong).filter(Boolean);setQueue(q);}
        if(typeof d.currentIndex==="number"&&d.currentIndex>=0)setIdx(d.currentIndex);
        // Apply what the bridge already told us immediately, then enrich in the background,
        // so the page never waits on network calls just to show the new song name/duration.
        var placeholder={id:d.songId,name:d.songName||"Unknown song",artist:"",artistId:void 0,album:"",albumId:void 0,picUrl:(song&&String(song.id)===String(d.songId)?song.picUrl:"")||"",dt:Number(d.duration||0)*1000,fee:0,vip:false};
        setSong(placeholder);setPage("song");setLi(-1);setLyrics([]);setComments([]);
        if(Number(d.duration)>0)setDur(Number(d.duration));
        withTimeout(detailSong(d.songId),8000).then(function(full){
          if(enrichTokenRef.current!==myToken)return null; // a newer auto-advance already superseded this one
          full=full||placeholder;
          setSong(full);
          if(Number(full.dt||0)>0)setDur(Number(full.dt)/1000);
          return Promise.all([withTimeout(nmGet("/lyric",{id:full.id}),8000),withTimeout(nmGet("/comment/music",{id:full.id,limit:50}),8000)]);
        }).then(function(a){
          if(!a||enrichTokenRef.current!==myToken)return;
          setLyrics(nmLrc(a[0]&&a[0].lrc&&a[0].lrc.lyric));setComments(a[1]&&a[1].comments||[]);
        }).catch(function(e){
          console.error("[Cloud Music] Failed to load details after auto-advance; basic song information is displayed:",e&&e.message||e);
        });
      }
    }).catch(function(e){console.error("[Cloud Music] Status polling failed at /status:",e&&e.message||e);});},500);
    return function(){clearInterval(timer);};
  },[lyrics,song]);
  // These refs preserve manual lyric-scroll intent across React effect rerenders.
  var lastUserScroll=rf(0), programmaticScroll=rf(false);
  ef(function(){
    // A user scroll marks the timestamp and prevents lyric snapping for a grace period.
    if(page!=="song")return;
    var box=lyricBox.current;
    if(!box)return;
    // Listen to the raw "scroll" event rather than mousedown/wheel/touchstart: dragging the
    // native scrollbar thumb itself doesn't reliably fire those on every engine (this app
    // runs inside the sim's embedded "GT" browser), but it always fires "scroll" repeatedly
    // for as long as the user is dragging. programmaticScroll distinguishes our own
    // auto-center calls (below) from the user actually moving the bar, and we keep
    // refreshing the timestamp on every such event, so the grace period restarts each time
    // and only begins counting down once the user actually lets go.
    var onScroll=function(){
      if(programmaticScroll.current)return;
      lastUserScroll.current=Date.now();
    };
    box.addEventListener("scroll",onScroll,false);
    return function(){box.removeEventListener("scroll",onScroll,false);};
  },[page,song&&song.id]);
  ef(function(){
    // Re-center only the active lyric line, and only when the user is not reading manually.
    if(!lyricBox.current||li<0)return;
    // Bug fix: previously this re-centered the active lyric line on every tick with no
    // regard for the user having just grabbed the scrollbar to read ahead/back (e.g. drag
    // to the bottom and release), which is what made the lyrics column appear to "snap
    // back to top". Skip the forced re-center for a few seconds after manual scrolling.
    if(Date.now()-lastUserScroll.current<4000)return;
    var box=lyricBox.current, el=box.querySelector('[data-li="'+li+'"]');
    if(!el)return;
    var boxRect=box.getBoundingClientRect(), elRect=el.getBoundingClientRect();
    var delta=(elRect.top+elRect.height/2)-(boxRect.top+boxRect.height/2);
    if(Math.abs(delta)<1)return;
    programmaticScroll.current=true;
    if(typeof box.scrollTo==="function")box.scrollTo({top:box.scrollTop+delta,behavior:"smooth"});
    else box.scrollTop=box.scrollTop+delta;
    setTimeout(function(){programmaticScroll.current=false;},600);
  },[li]);

  // Render a loading/empty state or a category-specific result table.
  var rowView=function(){
    if(loading)return(0,import_jsx_runtime50.jsx)("div",{className:"nm-empty",children:"Loading..."});
    if(!rows.length)return(0,import_jsx_runtime50.jsx)("div",{className:"nm-empty",children:"No content available"});
    if(searchType==="artist")return rows.map(function(x){return(0,import_jsx_runtime50.jsxs)("div",{className:"nm-card-row",onClick:function(){openArtist(x.id)},children:[(0,import_jsx_runtime50.jsx)("img",{className:"nm-avatar",src:x.picUrl||""}),(0,import_jsx_runtime50.jsxs)("div",{children:[(0,import_jsx_runtime50.jsx)("b",{children:x.name}),(0,import_jsx_runtime50.jsx)("div",{className:"nm-card-sub",children:"Artist"})]})]},x.id);});
    if(searchType==="album")return rows.map(function(x){return(0,import_jsx_runtime50.jsxs)("div",{className:"nm-card-row",onClick:function(){openAlbum(x.id)},children:[(0,import_jsx_runtime50.jsx)("img",{className:"nm-avatar nm-square",src:x.picUrl||""}),(0,import_jsx_runtime50.jsxs)("div",{children:[(0,import_jsx_runtime50.jsx)("b",{children:x.name}),(0,import_jsx_runtime50.jsx)("div",{className:"nm-card-sub",children:x.artist||""})]})]},x.id);});
    if(searchType==="playlist")return rows.map(function(x){return(0,import_jsx_runtime50.jsxs)("div",{className:"nm-card-row",onClick:function(){openPlaylist(x.id)},children:[(0,import_jsx_runtime50.jsx)("img",{className:"nm-avatar nm-square",src:x.picUrl||""}),(0,import_jsx_runtime50.jsxs)("div",{children:[(0,import_jsx_runtime50.jsx)("b",{children:x.name}),(0,import_jsx_runtime50.jsx)("div",{className:"nm-card-sub",children:x.artist||"Playlist"})]})]},x.id);});
    return(0,import_jsx_runtime50.jsx)("div",{className:"nm-song-table",children:rows.map(function(x,i){return(0,import_jsx_runtime50.jsxs)("div",{className:"nm-song-row",onClick:function(){loadSongData(x,rows,i)},onDoubleClick:function(){playAt(rows,i)},children:[
      (0,import_jsx_runtime50.jsx)("span",{className:"nm-song-num",children:String(i+1).padStart(2,"0")}),
      (0,import_jsx_runtime50.jsxs)("div",{className:"nm-song-main",children:[(0,import_jsx_runtime50.jsxs)("div",{className:"nm-song-title",children:[x.name,x.vip&&(0,import_jsx_runtime50.jsx)("span",{className:"nm-vip-badge",children:"VIP"})]}),(0,import_jsx_runtime50.jsx)("div",{className:"nm-song-sub",children:x.artist})]}),
      (0,import_jsx_runtime50.jsx)("div",{className:"nm-song-album",children:x.album||"-"}),
      (0,import_jsx_runtime50.jsx)("button",{className:"nm-row-action",onClick:function(e){e.stopPropagation();playAt(rows,i)},children:"PLAY"}),
      (0,import_jsx_runtime50.jsx)("button",{className:"nm-row-action",onClick:function(e){e.stopPropagation();loadSongData(x,rows,i)},children:"Details"})
    ]},x.id+"-"+i);})});
  };

  // Select the main content subtree according to the active page.
  var content;
  // Song page: cover/playback, metadata, lyric scroller, and comments.
  if(page==="song"&&song)content=(0,import_jsx_runtime50.jsxs)("div",{className:"nm-song-page",children:[
    (0,import_jsx_runtime50.jsxs)("div",{className:"nm-song-hero",children:[
      (0,import_jsx_runtime50.jsxs)("div",{className:"nm-cover-column",children:[(0,import_jsx_runtime50.jsx)("div",{className:"nm-vinyl",children:(0,import_jsx_runtime50.jsx)("img",{src:song.picUrl||""})}),(0,import_jsx_runtime50.jsx)("button",{className:"nm-primary-btn",onClick:toggle,children:playing?"Pause":"Play now"})]}),
      (0,import_jsx_runtime50.jsxs)("div",{className:"nm-lyrics-column",children:[
        (0,import_jsx_runtime50.jsxs)("h1",{children:[song.name,song.vip&&(0,import_jsx_runtime50.jsx)("span",{className:"nm-vip-badge",children:"VIP"})]}),
        (0,import_jsx_runtime50.jsxs)("div",{className:"nm-song-meta",children:["Artist: ",(0,import_jsx_runtime50.jsx)("button",{className:"nm-link-btn",onClick:function(){if(song.artistId)openArtist(song.artistId)},children:song.artist})," / ",(0,import_jsx_runtime50.jsx)("button",{className:"nm-link-btn",onClick:function(){if(song.albumId)openAlbum(song.albumId)},children:song.album||"Unknown album"}),(0,import_jsx_runtime50.jsx)("button",{className:"nm-like-btn",onClick:like,children:liked?"Liked":"Favorite song"})]}),
        (0,import_jsx_runtime50.jsx)("div",{className:"nm-lyrics",ref:lyricBox,children:lyrics.length?lyrics.map(function(x,i){return(0,import_jsx_runtime50.jsx)("div",{"data-li":i,className:"nm-lyric-line"+(i===li?" active":""),children:x.text},i);}):(0,import_jsx_runtime50.jsx)("div",{className:"nm-empty",children:"No lyrics available"})})
      ]})
    ]}),
    (0,import_jsx_runtime50.jsxs)("div",{className:"nm-comments-section",children:[(0,import_jsx_runtime50.jsxs)("div",{className:"nm-section-head",children:[(0,import_jsx_runtime50.jsx)("h2",{children:"Comments"}),(0,import_jsx_runtime50.jsx)("span",{children:comments.length+" items"})]}),comments.map(function(c){return(0,import_jsx_runtime50.jsxs)("div",{className:"nm-comment",children:[(0,import_jsx_runtime50.jsxs)("div",{children:[(0,import_jsx_runtime50.jsx)("b",{className:"nm-comment-user",children:c.user&&c.user.nickname||"Cloud Music user"}),(0,import_jsx_runtime50.jsx)("div",{className:"nm-comment-text",children:c.content}),(0,import_jsx_runtime50.jsx)("div",{className:"nm-comment-time",children:c.time?new Date(c.time).toLocaleString():""})]})]},c.commentId);})]})
  ]});
  // Discover page: welcome panel and the user's visible playlists.
  else if(page==="discover")content=(0,import_jsx_runtime50.jsxs)("div",{children:[
    (0,import_jsx_runtime50.jsxs)("div",{className:"nm-discover-hero",children:[(0,import_jsx_runtime50.jsx)("div",{className:"nm-eyebrow",children:"NETEASE CLOUD MUSIC"}),(0,import_jsx_runtime50.jsx)("h1",{children:"Your music deserves a quiet space."}),(0,import_jsx_runtime50.jsx)("p",{children:"A complete Liquid Glass player with sign-in, search, playlists, lyrics, comments, favorites, artists, albums, history, and continuous playback."}),(0,import_jsx_runtime50.jsx)("button",{className:"nm-primary-btn",onClick:function(){setPage("search")},children:"Start search"})]}),
    (0,import_jsx_runtime50.jsxs)("div",{className:"nm-discover-grid",children:pls.slice(0,8).map(function(p){return(0,import_jsx_runtime50.jsxs)("div",{className:"nm-playlist-card",onClick:function(){openPlaylist(p.id)},children:[(0,import_jsx_runtime50.jsx)("img",{src:p.coverImgUrl||""}),(0,import_jsx_runtime50.jsx)("div",{className:"nm-card-title",children:p.name}),(0,import_jsx_runtime50.jsx)("div",{className:"nm-card-sub",children:(p.trackCount||0)+"  songs"})]},p.id);})})
  ]});
  // List page: optional detail header, search category tabs, and result rows.
  else content=(0,import_jsx_runtime50.jsxs)("div",{className:"nm-list-page",children:[
    detail&&(page==="playlist"||page==="artist"||page==="album")&&(0,import_jsx_runtime50.jsxs)("div",{className:"nm-detail-head",children:[(0,import_jsx_runtime50.jsx)("img",{src:detail.coverImgUrl||detail.picUrl||(detail.artist&&detail.artist.picUrl)||""}),(0,import_jsx_runtime50.jsxs)("div",{children:[(0,import_jsx_runtime50.jsx)("div",{className:"nm-eyebrow",children:page.toUpperCase()}),(0,import_jsx_runtime50.jsx)("h1",{children:detail.name||"Untitled"}),(0,import_jsx_runtime50.jsx)("p",{children:detail.description||(detail.artist&&detail.artist.name)||""}),(0,import_jsx_runtime50.jsx)("button",{className:"nm-primary-btn small",onClick:function(){playAt(rows,0)},children:"Play all"})]})]}),
    page==="search"&&(0,import_jsx_runtime50.jsx)("div",{className:"nm-search-tabs",children:[["song","Songs"],["artist","Artist"],["album","Album"],["playlist","Playlist"]].map(function(x){return(0,import_jsx_runtime50.jsx)("button",{className:"nm-tab"+(searchType===x[0]?" active":""),onClick:function(){search(x[0])},children:x[1]},x[0]);})}),
    rowView()
  ]});

  // Derive the human-readable page title shown in the top bar.
  var title=page==="discover"?"Discover":page==="search"?"Search":page==="song"?"Song Details":page==="playlist"?"Playlist":page==="artist"?"Artist":page==="album"?"Album":page==="history"?"History":"Liked Music";
  // Root music layout: sidebar, main content, persistent player, and sign-in modal.
  return(0,import_jsx_runtime50.jsxs)("div",{className:"nm-app",children:[
    (0,import_jsx_runtime50.jsxs)("aside",{className:"nm-sidebar",children:[
      (0,import_jsx_runtime50.jsxs)("div",{className:"nm-brand",onClick:function(){setPage("discover")},children:[(0,import_jsx_runtime50.jsxs)("div",{children:[(0,import_jsx_runtime50.jsx)("b",{children:"MUSIC PLAYER"}),(0,import_jsx_runtime50.jsx)("span",{children:""})]})]}),
      [["Discover","discover",function(){setPage("discover")}],["Search","search",function(){setPage("search")}],["Liked Music","liked",likedList],["History","history",history]].map(function(x){return(0,import_jsx_runtime50.jsx)("button",{className:"nm-nav"+(page===x[1]?" active":""),onClick:x[2],children:x[0]},x[1]);}),
      (0,import_jsx_runtime50.jsx)("div",{className:"nm-side-label",children:"My Playlists"}),
      pls.slice(0,8).map(function(p){return(0,import_jsx_runtime50.jsx)("button",{className:"nm-playlist-nav",onClick:function(){openPlaylist(p.id)},children:p.name},p.id)}),
      (0,import_jsx_runtime50.jsx)("div",{className:"nm-side-user",children:user?(0,import_jsx_runtime50.jsxs)("div",{className:"nm-user-line",children:[(0,import_jsx_runtime50.jsxs)("div",{children:[(0,import_jsx_runtime50.jsx)("b",{children:user.nickname}),(0,import_jsx_runtime50.jsx)("button",{className:"nm-mini-btn",onClick:logout,children:"Sign out"})]})]}):(0,import_jsx_runtime50.jsx)("button",{className:"nm-login-btn",onClick:function(){setLogin(true)},children:"Sign in"})})
    ]}),
    (0,import_jsx_runtime50.jsxs)("main",{className:"nm-main",children:[
      (0,import_jsx_runtime50.jsxs)("header",{className:"nm-topbar",children:[(0,import_jsx_runtime50.jsx)("button",{className:"nm-back-btn",onClick:function(){setPage("discover")},children:"BACK"}),(0,import_jsx_runtime50.jsxs)("div",{className:"nm-search-shell",children:[(0,import_jsx_runtime50.jsx)("span",{children:"SEARCH"}),(0,import_jsx_runtime50.jsx)("input",{value:keyword,placeholder:"Search songs, artists, albums, and playlists",onChange:function(e){setKeyword(e.target.value)},onKeyDown:function(e){if(e.key==="Enter")search()}}),(0,import_jsx_runtime50.jsx)("button",{onClick:function(){search()},children:"Search"})]}),(0,import_jsx_runtime50.jsx)("span",{className:"nm-page-title",children:title})]}),
      (0,import_jsx_runtime50.jsx)("div",{className:"nm-content",children:content})
    ]}),
    song&&(0,import_jsx_runtime50.jsxs)("footer",{className:"nm-player",children:[
      (0,import_jsx_runtime50.jsxs)("div",{className:"nm-now",children:[(0,import_jsx_runtime50.jsx)("img",{src:song.picUrl||""}),(0,import_jsx_runtime50.jsxs)("div",{children:[(0,import_jsx_runtime50.jsxs)("b",{children:[song.name,song.vip&&(0,import_jsx_runtime50.jsx)("span",{className:"nm-vip-badge",children:"VIP"})]}),(0,import_jsx_runtime50.jsx)("span",{children:song.artist})]})]}),
      (0,import_jsx_runtime50.jsxs)("div",{className:"nm-player-center",children:[(0,import_jsx_runtime50.jsxs)("div",{className:"nm-player-buttons",children:[(0,import_jsx_runtime50.jsx)("button",{onClick:function(){next(-1)},children:"PREV"}),(0,import_jsx_runtime50.jsx)("button",{className:"main",onClick:toggle,children:playing?"PAUSE":"PLAY"}),(0,import_jsx_runtime50.jsx)("button",{onClick:function(){next(1)},children:"NEXT"})]}),(0,import_jsx_runtime50.jsxs)("div",{className:"nm-progress-wrap",children:[(0,import_jsx_runtime50.jsx)("span",{children:nmTime(time)}),(0,import_jsx_runtime50.jsx)("div",{className:"nm-progress",onClick:seek,children:(0,import_jsx_runtime50.jsx)("div",{className:"nm-progress-fill",style:{width:(dur?time/dur*100:0)+"%"}})}),(0,import_jsx_runtime50.jsx)("span",{children:nmTime(dur)})]})]}),
      (0,import_jsx_runtime50.jsxs)("div",{className:"nm-player-tools",children:[(0,import_jsx_runtime50.jsx)("button",{onClick:like,children:liked?"LIKE":"LIKE"}),(0,import_jsx_runtime50.jsx)("span",{children:"VOL"}),(0,import_jsx_runtime50.jsx)("input",{type:"range",min:"0",max:"1",step:".01",value:vol,onChange:function(e){setVol(+e.target.value)}})]})
    ]}),
    login&&(0,import_jsx_runtime50.jsx)("div",{className:"nm-modal-mask",children:(0,import_jsx_runtime50.jsxs)("div",{className:"nm-login-modal",children:[
      (0,import_jsx_runtime50.jsx)("button",{className:"nm-modal-close",onClick:function(){setLogin(false)},children:"CLOSE"}),
      (0,import_jsx_runtime50.jsx)("div",{className:"nm-eyebrow",children:"NETEASE ACCOUNT"}),
      (0,import_jsx_runtime50.jsx)("h2",{children:"Sign in to Cloud Music"}),
      (0,import_jsx_runtime50.jsxs)("div",{className:"nm-cookie-toggle",children:[
        (0,import_jsx_runtime50.jsx)("button",{className:loginMode==="phone"?"active":"",onClick:function(){setLoginMode("phone")},children:"Verification code"}),
        (0,import_jsx_runtime50.jsx)("button",{className:loginMode==="cookie"?"active":"",onClick:function(){setLoginMode("cookie")},children:"Import Cookie"})
      ]}),
      loginMode==="phone"?(0,import_jsx_runtime50.jsxs)(externalReact.Fragment,{children:[
        (0,import_jsx_runtime50.jsx)("p",{children:"Sign in with a phone number verification code. Credentials are kept only in the current EFB session."}),
        (0,import_jsx_runtime50.jsx)("input",{className:"nm-modal-input",placeholder:"Phone number",value:phone,onChange:function(e){setPhone(e.target.value)}}),
        (0,import_jsx_runtime50.jsx)("input",{className:"nm-modal-input",placeholder:"Country code (optional), for example 1",value:country,onChange:function(e){setCountry(e.target.value)}}),
        (0,import_jsx_runtime50.jsxs)("div",{className:"nm-captcha-row",children:[(0,import_jsx_runtime50.jsx)("input",{className:"nm-modal-input",placeholder:"Verification code",value:captcha,onChange:function(e){setCaptcha(e.target.value)},onKeyDown:function(e){if(e.key==="Enter")doLogin()}}),(0,import_jsx_runtime50.jsx)("button",{className:"nm-mini-btn nm-captcha-btn",onClick:sendCaptcha,disabled:cd>0||sendingCode,children:cd>0?cd+"s":(sendingCode?"Sending...":"Send code")})]}),
        (0,import_jsx_runtime50.jsx)("button",{className:"nm-primary-btn full",onClick:doLogin,children:loading?"Signing in...":"Sign in"})
      ]}):(0,import_jsx_runtime50.jsxs)(externalReact.Fragment,{children:[
        (0,import_jsx_runtime50.jsx)("p",{children:"Paste the complete Cookie obtained after signing in on mobile or web (it must include MUSIC_U). No verification code is required."}),
        (0,import_jsx_runtime50.jsx)("textarea",{className:"nm-modal-textarea",placeholder:"MUSIC_U=xxxxxx; ...",value:importCookie,onChange:function(e){setImportCookie(e.target.value)}}),
        (0,import_jsx_runtime50.jsx)("button",{className:"nm-primary-btn full",onClick:doImportCookie,children:loading?"Importing...":"Import and sign in"})
      ]})
    ]})}),
    toast&&(0,import_jsx_runtime50.jsx)("div",{className:"nm-toast",children:toast})
  ]});
};

var SIMBRIDGE_URL = "http://localhost:8380";

// PDF and image viewer component backed by SimBridge.
// PDF and image viewer component backed by SimBridge.
var PDFViewer = function PDFViewer() {
    // Available PDF and image filenames from SimBridge.
    var _useState = (0, externalReact.useState)([]),
        _useState2 = _slicedToArray(_useState, 2),
        pdfs = _useState2[0],
        setPdfs = _useState2[1];
    
    var _useState3 = (0, externalReact.useState)([]),
        _useState4 = _slicedToArray(_useState3, 2),
        images = _useState4[0],
        setImages = _useState4[1];
    
    var _useState5 = (0, externalReact.useState)(null),
        _useState6 = _slicedToArray(_useState5, 2),
        selectedPdf = _useState6[0],
        setSelectedPdf = _useState6[1];
    
    var _useState7 = (0, externalReact.useState)(null),
        _useState8 = _slicedToArray(_useState7, 2),
        selectedImage = _useState8[0],
        setSelectedImage = _useState8[1];
    
    var _useState9 = (0, externalReact.useState)(null),
        _useState10 = _slicedToArray(_useState9, 2),
        currentPageImage = _useState10[0],
        setCurrentPageImage = _useState10[1];
    
    var _useState11 = (0, externalReact.useState)(1),
        _useState12 = _slicedToArray(_useState11, 2),
        currentPage = _useState12[0],
        setCurrentPage = _useState12[1];
    
    var _useState13 = (0, externalReact.useState)(0),
        _useState14 = _slicedToArray(_useState13, 2),
        totalPages = _useState14[0],
        setTotalPages = _useState14[1];
    
    var _useState15 = (0, externalReact.useState)(false),
        _useState16 = _slicedToArray(_useState15, 2),
        loading = _useState16[0],
        setLoading = _useState16[1];
    
    var _useState17 = (0, externalReact.useState)(false),
        _useState18 = _slicedToArray(_useState17, 2),
        simConnected = _useState18[0],
        setSimConnected = _useState18[1];
    
    var _useStateZoom = (0, externalReact.useState)(1),
        _useStateZoom2 = _slicedToArray(_useStateZoom, 2),
        zoom = _useStateZoom2[0],
        setZoom = _useStateZoom2[1];
    
    // DOM refs hold the scrollable image viewport and overlay navigation canvas.
    var imgContainerRef = (0, externalReact.useRef)(null);
    var canvasRef = (0, externalReact.useRef)(null);
    
    
    // Downloads one rendered PDF page as a browser blob and replaces the old object URL.
    var loadPdfPage = function(filename, pageNum) {
        if (!filename) return;
        setLoading(true);
        var url = SIMBRIDGE_URL + "/api/v1/utility/pdf?filename=" 
            + encodeURIComponent(filename) + "&pagenumber=" + pageNum
            + "&_t=" + Date.now();
        
        fetch(url)
            .then(function(r) { 
                if (!r.ok) throw new Error("HTTP " + r.status);
                return r.blob(); 
            })
            .then(function(blob) {
                var imgUrl = URL.createObjectURL(blob);
                if (currentPageImage) URL.revokeObjectURL(currentPageImage);
                setCurrentPageImage(imgUrl);
                setZoom(1);
                if (imgContainerRef.current) imgContainerRef.current.scrollTo(0, 0);
                setLoading(false);
            })
            .catch(function(err) {
                console.error("[PDF] Load failed:", err);
                setLoading(false);
            });
    };
    
    // Downloads a standalone image through the SimBridge image endpoint.
    var loadImageFile = function(filename) {
        setLoading(true);
        var url = SIMBRIDGE_URL + "/api/v1/utility/image?filename=" 
            + encodeURIComponent(filename) + "&_t=" + Date.now();
        
        fetch(url)
            .then(function(r) { 
                if (!r.ok) throw new Error("HTTP " + r.status);
                return r.blob(); 
            })
            .then(function(blob) {
                var imgUrl = URL.createObjectURL(blob);
                if (currentPageImage) URL.revokeObjectURL(currentPageImage);
                setCurrentPageImage(imgUrl);
                setZoom(1);
                if (imgContainerRef.current) imgContainerRef.current.scrollTo(0, 0);
                setLoading(false);
            })
            .catch(function(err) {
                console.error("[PDF] Image load failed:", err);
                setLoading(false);
            });
    };
    
    // Selecting a PDF resets its page state, reads the page count, then loads page one.
    var selectPdf = function(filename) {
        console.log("[PDF] Selected PDF:", filename);
        setSelectedPdf(filename);
        setSelectedImage(null);
        setCurrentPage(1);
        
        var numpagesUrl = SIMBRIDGE_URL + "/api/v1/utility/pdf/numpages?filename=" 
            + encodeURIComponent(filename);
        fetch(numpagesUrl)
            .then(function(r) { return r.json(); })
            .then(function(num) {
                var pageCount = typeof num === "number" ? num :
                    (num && (num.numpages || num.pages || num.totalPages));
                setTotalPages(Number(pageCount) || 0);
                loadPdfPage(filename, 1);
            })
            .catch(function(err) {
                console.error("[PDF] Failed to read page count:", err);
                setTotalPages(0);
                loadPdfPage(filename, 1);
            });
    };
    
    // Selecting an image clears PDF-specific state and loads the image directly.
    var selectImageFile = function(filename) {
        console.log("[PDF] Selected image:", filename);
        setSelectedImage(filename);
        setSelectedPdf(null);
        setTotalPages(0);
        setCurrentPage(1);
        loadImageFile(filename);
    };
    
    // Navigates to the previous PDF page only when a previous page exists.
    var goToPrevPage = function() {
        if (currentPage > 1 && selectedPdf) {
            var newPage = currentPage - 1;
            setCurrentPage(newPage);
            loadPdfPage(selectedPdf, newPage);
        }
    };
    
    // Navigates to the next PDF page only when a next page exists.
    var goToNextPage = function() {
        if (currentPage < totalPages && selectedPdf) {
            var newPage = currentPage + 1;
            setCurrentPage(newPage);
            loadPdfPage(selectedPdf, newPage);
        }
    };
    
    // Zoom controls keep the scale between 50% and 300%.
    var zoomIn = function() {
        setZoom(Math.min(zoom + 0.25, 3.0));
    };
    
    var zoomOut = function() {
        setZoom(Math.max(zoom - 0.25, 0.5));
    };
    
    var resetZoom = function() {
        setZoom(1);
        if (imgContainerRef.current) {
            imgContainerRef.current.scrollTo(0, 0);
        }
    };
    
    // Panning methods scroll the image viewport in small, smooth increments.
    var panUp = function() {
        if (imgContainerRef.current) {
            imgContainerRef.current.scrollBy({ top: -80, behavior: 'smooth' });
        }
    };
    
    var panDown = function() {
        if (imgContainerRef.current) {
            imgContainerRef.current.scrollBy({ top: 80, behavior: 'smooth' });
        }
    };
    
    var panLeft = function() {
        if (imgContainerRef.current) {
            imgContainerRef.current.scrollBy({ left: -80, behavior: 'smooth' });
        }
    };
    
    var panRight = function() {
        if (imgContainerRef.current) {
            imgContainerRef.current.scrollBy({ left: 80, behavior: 'smooth' });
        }
    };
    
    // Checks SimBridge health, then loads both PDF and image file inventories.
    var checkConnection = function() {
        console.log("[PDF] Check SimBridge Connection...");
        fetch(SIMBRIDGE_URL + "/health")
            .then(function(r) { return r.json(); })
            .then(function(data) {
                if (data.status === "ok") {
                    console.log("[PDF] SimBridge Connection successful");
                    setSimConnected(true);
                    return Promise.all([
                        fetch(SIMBRIDGE_URL + "/api/v1/utility/pdf/list").then(function(r) { return r.ok ? r.json() : []; }),
                        fetch(SIMBRIDGE_URL + "/api/v1/utility/image/list").then(function(r) { return r.ok ? r.json() : []; })
                    ]);
                }
                throw new Error("Connection failed");
            })
            .then(function(results) {
                console.log("[PDF] PDF list:", results[0]);
                console.log("[PDF] Image list:", results[1]);
                setPdfs(results[0] || []);
                setImages(results[1] || []);
            })
            .catch(function(err) {
                console.error("[PDF] Connection failed:", err);
                setSimConnected(false);
            });
    };
    
    // Manual refresh uses the same health-and-list workflow as initial mount.
    var refresh = function() {
        checkConnection();
    };
    
    // Run the health check once when the PDF viewer mounts.
    (0, externalReact.useEffect)(function() {
        checkConnection();
    }, []);
    
    // Redraw the 48px navigation canvas whenever page or document state changes.
    (0, externalReact.useEffect)(function() {
        var canvas = canvasRef.current;
        if (!canvas || !selectedPdf || totalPages === 0) return;
        
        var ctx = canvas.getContext("2d");
        var width = canvas.width = canvas.clientWidth;
        var height = canvas.height = canvas.clientHeight;
        
        ctx.clearRect(0, 0, width, height);
        ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
        ctx.fillRect(0, 0, width, 48);
        
        ctx.fillStyle = currentPage <= 1 ? "rgba(100, 116, 139, 0.5)" : "#38bdf8";
        ctx.beginPath();
        ctx.moveTo(20 + 10, 24 - 8);
        ctx.lineTo(20, 24);
        ctx.lineTo(20 + 10, 24 + 8);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(20 - 2, 24 - 10);
        ctx.lineTo(20 - 2, 24 + 10);
        ctx.lineWidth = 2;
        ctx.stroke();
        
        ctx.fillStyle = "#e2e8f0";
        ctx.font = "14px monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(currentPage + " / " + totalPages, width / 2, 24);
        
        ctx.fillStyle = currentPage >= totalPages ? "rgba(100, 116, 139, 0.5)" : "#38bdf8";
        ctx.beginPath();
        ctx.moveTo(width - 20 - 10, 24 - 8);
        ctx.lineTo(width - 20, 24);
        ctx.lineTo(width - 20 - 10, 24 + 8);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(width - 20 + 2, 24 - 10);
        ctx.lineTo(width - 20 + 2, 24 + 10);
        ctx.stroke();
        
        canvas.prevBtnRect = { x: 0, y: 0, w: 60, h: 48 };
        canvas.nextBtnRect = { x: width - 60, y: 0, w: 60, h: 48 };
        
    }, [currentPage, totalPages, selectedPdf]);
    
    // Converts pointer coordinates to canvas pixels and handles previous/next hit areas.
    var handleCanvasClick = function(e) {
        var canvas = canvasRef.current;
        if (!canvas || !selectedPdf) return;
        
        var rect = canvas.getBoundingClientRect();
        var scaleX = canvas.width / rect.width;
        var scaleY = canvas.height / rect.height;
        
        var mouseX = (e.clientX - rect.left) * scaleX;
        var mouseY = (e.clientY - rect.top) * scaleY;
        
        if (canvas.prevBtnRect && 
            mouseX >= 0 && mouseX <= 60 && mouseY >= 0 && mouseY <= 48) {
            if (currentPage > 1) goToPrevPage();
            return;
        }
        
        if (canvas.nextBtnRect && 
            mouseX >= canvas.width - 60 && mouseX <= canvas.width && mouseY >= 0 && mouseY <= 48) {
            if (currentPage < totalPages) goToNextPage();
            return;
        }
    };
    
    
    // Before connection and file discovery complete, show a focused connection screen.
    if (!simConnected && !pdfs.length && !images.length) {
        return /* @__PURE__ */ (0, import_jsx_runtime50.jsxs)("div", { className: "pdf-container", style: { alignItems: "center", justifyContent: "center", flexDirection: "column" }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("div", { className: "pdf-loading", children: "Connecting to SimBridge..." }),
            /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("div", { style: { fontSize: "12px", color: "#64748b", marginTop: "12px" }, children: SIMBRIDGE_URL })
        ] });
    }
    
    // Merge PDF and image lists into one active document sidebar collection.
    var allFiles = [
        ...pdfs.map(function(f) { return { name: f, type: "pdf", icon: "PDF" }; }),
        ...images.map(function(f) { return { name: f, type: "image", icon: "IMAGE" }; })
    ];
    
    // Main PDF layout contains the file sidebar and document viewing area.
    return /* @__PURE__ */ (0, import_jsx_runtime50.jsxs)("div", { className: "pdf-container", children: [
        // Sidebar: document inventory, refresh action, zoom, and pan controls.
        /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("div", { className: "pdf-sidebar", children: /* @__PURE__ */ (0, import_jsx_runtime50.jsxs)("div", { className: "pdf-sidebar-inner", children: [
            /* File list */
            /* @__PURE__ */ (0, import_jsx_runtime50.jsxs)("div", { className: "pdf-file-section", children: [
                /* @__PURE__ */ (0, import_jsx_runtime50.jsxs)("div", { className: "pdf-sidebar-header", children: [
                    "Documents",
                    /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("button", { className: "pdf-refresh-btn", onClick: refresh, children: "RE" })
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("div", { className: "pdf-file-list", children: allFiles.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("div", { className: "pdf-empty-small", children: "No documents found\n\nPlace PDF files in\nFlyByWireSim\\Simbridge\\resources\\pdfs" }) : allFiles.map(function(file, idx) {
                    var isActive = (file.type === "pdf" && selectedPdf === file.name) || (file.type === "image" && selectedImage === file.name);
                    return /* @__PURE__ */ (0, import_jsx_runtime50.jsxs)(
                        "div",
                        {
                            className: "pdf-file-item" + (isActive ? " pdf-file-item--active" : ""),
                            onClick: function() { 
                                if (file.type === "pdf") selectPdf(file.name);
                                else selectImageFile(file.name);
                            },
                            children: [
                                /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("span", { className: "pdf-file-icon", children: file.icon }),
                                /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("span", { className: "pdf-file-name", children: file.name })
                            ]
                        },
                        file.name + "_" + idx
                    );
                }) })
            ] }),
            
            /* @__PURE__ */ (0, import_jsx_runtime50.jsxs)("div", { className: "pdf-control-section", children: [
                /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("div", { className: "pdf-control-title", children: "Zoom" }),
                /* @__PURE__ */ (0, import_jsx_runtime50.jsxs)("div", { className: "pdf-control-buttons", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("button", { className: "pdf-control-btn", onClick: zoomOut, children: "−" }),
                    /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("span", { className: "pdf-control-value", children: Math.round(zoom * 100) + "%" }),
                    /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("button", { className: "pdf-control-btn", onClick: zoomIn, children: "+" }),
                    /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("button", { className: "pdf-control-btn", onClick: resetZoom, children: "RE" })
                ] })
            ] }),
            
            /* @__PURE__ */ (0, import_jsx_runtime50.jsxs)("div", { className: "pdf-control-section", children: [
                /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("div", { className: "pdf-control-title", children: "Pan" }),
                /* @__PURE__ */ (0, import_jsx_runtime50.jsxs)("div", { className: "pdf-dpad", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("div", { className: "pdf-dpad-row", children: /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("button", { className: "pdf-dpad-btn pdf-dpad-up", onClick: panUp, children: "▲" }) }),
                    /* @__PURE__ */ (0, import_jsx_runtime50.jsxs)("div", { className: "pdf-dpad-row", children: [
                        /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("button", { className: "pdf-dpad-btn", onClick: panLeft, children: "◀" }),
                        /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("div", { className: "pdf-dpad-center" }),
                        /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("button", { className: "pdf-dpad-btn", onClick: panRight, children: "▶" })
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("div", { className: "pdf-dpad-row", children: /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("button", { className: "pdf-dpad-btn pdf-dpad-down", onClick: panDown, children: "▼" }) })
                ] })
            ] })
        ] }) }),
        
        // Viewer: page navigation overlay, loading state, and selected document image.
        /* @__PURE__ */ (0, import_jsx_runtime50.jsxs)("div", { className: "pdf-viewer-area", children: [
            selectedPdf && totalPages > 0 && /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("canvas", {
                ref: canvasRef,
                className: "pdf-canvas-overlay",
                style: { position: "absolute", top: 0, left: 0, width: "100%", height: "48px", zIndex: 20, cursor: "pointer" },
                onClick: handleCanvasClick
            }),
            loading && /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("div", { className: "pdf-loading", children: "Loading..." }),
            !loading && currentPageImage && /* @__PURE__ */ (0, import_jsx_runtime50.jsxs)("div", {
                ref: imgContainerRef,
                className: "pdf-image-container",
                children: [
                    /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("img", { 
                        src: currentPageImage, 
                        className: "pdf-image", 
                        alt: "Document",
                        style: { transform: "scale(" + zoom + ")", transformOrigin: "0 0" }
                    })
                ]
            }),
            !loading && !currentPageImage && (selectedPdf || selectedImage) && /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("div", { className: "pdf-empty", children: "Loading..." }),
            !selectedPdf && !selectedImage && /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("div", { className: "pdf-empty", children: "Select a document from the left." })
        ] })
    ] });
};
// ========== CEF Browser component ==========

// CEF browser component using a WebSocket frame stream.
var CEFBrowser = function CEFBrowser() {
    // URL bar text is separate from the last known browser URL.
    var _useState = (0, externalReact.useState)("https://www.bing.com"),
        _useState2 = _slicedToArray(_useState, 2),
        urlInput = _useState2[0],
        setUrlInput = _useState2[1];
    // Connection status text and loading indicators drive the toolbar and overlay.
    var _useState3 = (0, externalReact.useState)("Disconnected"),
        _useState4 = _slicedToArray(_useState3, 2),
        status = _useState4[0],
        setStatus = _useState4[1];
    var _useState5 = (0, externalReact.useState)(false),
        _useState6 = _slicedToArray(_useState5, 2),
        connected = _useState6[0],
        setConnected = _useState6[1];
    var _useState7 = (0, externalReact.useState)(false),
        _useState8 = _slicedToArray(_useState7, 2),
        loading = _useState8[0],
        setLoading = _useState8[1];

    // Refs retain WebSocket/timer/resources and avoid state-only DOM timing races.
    var wsRef = (0, externalReact.useRef)(null);
    var canvasRef = (0, externalReact.useRef)(null);
    var contentRef = (0, externalReact.useRef)(null);
    var imageRef = (0, externalReact.useRef)(null);
    var reconnectRef = (0, externalReact.useRef)(null);
    var editingUrlRef = (0, externalReact.useRef)(false);
    var keyTrapRef = (0, externalReact.useRef)(null);
    var currentUrlRef = (0, externalReact.useRef)("https://www.bing.com");
    var frameRequestRef = (0, externalReact.useRef)(null);
    var heartbeatIntervalRef = (0, externalReact.useRef)(null);

    // Sends a JSON command only if the stream socket is currently open.
    var send = function(payload) {
        if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
            wsRef.current.send(JSON.stringify(payload));
        }
    };

    // Clears the stream canvas and fills it with the dark empty background.
    var clearCanvas = function() {
        var canvas = canvasRef.current;
        if (!canvas) return;
        var ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
    };

    // Coalesces incoming frames with animation frames, then redraws the latest image.
    var drawFrame = function(src, width, height) {
        var canvas = canvasRef.current;
        if (!canvas) return;
        
        if (frameRequestRef.current) {
            cancelAnimationFrame(frameRequestRef.current);
        }
        
        frameRequestRef.current = requestAnimationFrame(function() {
            var image = imageRef.current || new Image();
            imageRef.current = image;
            image.onload = function() {
                canvas.width = width || image.naturalWidth || 1024;
                canvas.height = height || image.naturalHeight || 680;
                var ctx = canvas.getContext("2d");
                ctx.clearRect(0, 0, canvas.width, canvas.height);
                ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
                frameRequestRef.current = null;
            };
            image.onerror = function() {
                frameRequestRef.current = null;
            };
            image.src = src;
        });
    };

    // Opens and owns the WebSocket stream, including reconnect and heartbeat behavior.
    var connectStream = function() {
        if (reconnectRef.current) clearTimeout(reconnectRef.current);
        setStatus("Connecting to EFB stream...");

        var ws = new WebSocket("ws://localhost:2333/stream");
        wsRef.current = ws;

        ws.onopen = function() {
            // On connection, report status and immediately send the current canvas size.
            setConnected(true);
            setStatus("Connected");
            setLoading(false);
            
            var canvas = canvasRef.current;
            if (canvas) {
                var rect = canvas.getBoundingClientRect();
                send({ 
                    kind: "resize", 
                    width: Math.round(rect.width) || 1024, 
                    height: Math.round(rect.height) || 680 
                });
            }
            
            if (heartbeatIntervalRef.current) clearInterval(heartbeatIntervalRef.current);
            heartbeatIntervalRef.current = setInterval(function() {
                // The ping keeps the local stream alive and detects stale connections.
                if (ws.readyState === WebSocket.OPEN) {
                    ws.send(JSON.stringify({ kind: "ping" }));
                }
            }, 15000);
        };

        ws.onmessage = function(event) {
            // Parse every server message defensively because frame payloads are external data.
            try {
                var message = JSON.parse(event.data);
                
                // Frame: redraw the CEF screenshot at the supplied dimensions.
                if (message.type === 'frame') {
                    drawFrame(message.image, message.width, message.height);
                    return;
                }
                
                // URL: synchronize the address bar unless the user is currently editing it.
                if (message.type === 'url') {
                    console.log('[EFB] URL changed to:', message.url);
                    currentUrlRef.current = message.url;
                    if (!editingUrlRef.current) {
                        setUrlInput(message.url);
                    }
                    setLoading(false);
                    clearCanvas();
                    return;
                }
                
                // Loading: show/clear the loading overlay and remove stale frame pixels.
                if (message.type === 'loading') {
                    setLoading(message.loading);
                    if (message.loading) {
                        clearCanvas();
                    }
                    return;
                }
                
                // Status: update connection state and synchronize server-known URL state.
                if (message.type === 'status') {
                    setConnected(Boolean(message.connected));
                    setStatus(message.message || (message.connected ? "Connected" : "Disconnected"));
                    if (message.url && !editingUrlRef.current) {
                        currentUrlRef.current = message.url;
                        setUrlInput(message.url);
                    }
                    if (!message.connected) {
                        clearCanvas();
                    }
                }
            } catch (err) {
                console.warn("WS parse error:", err);
            }
        };

        // Network/socket errors only change status; close handling schedules reconnect.
        ws.onerror = function() {
            setConnected(false);
            setStatus("Connection error");
            if (heartbeatIntervalRef.current) clearInterval(heartbeatIntervalRef.current);
        };

        ws.onclose = function() {
            // Close the UI stream, clear drawing, stop heartbeat, and retry after 3 seconds.
            setConnected(false);
            setStatus("Disconnected");
            setLoading(false);
            clearCanvas();
            if (heartbeatIntervalRef.current) clearInterval(heartbeatIntervalRef.current);
            reconnectRef.current = setTimeout(connectStream, 3000);
        };
    };

    // Normalizes the address, updates local state, and sends one navigate command.
    var navigateTo = function(targetUrl) {
        var url = targetUrl || urlInput;
        if (!url.startsWith("http://") && !url.startsWith("https://")) {
            url = "https://" + url;
        }
        editingUrlRef.current = false;
        setUrlInput(url);
        currentUrlRef.current = url;
        setLoading(true);
        clearCanvas();
        send({ kind: "command", command: "navigate", url: url });
    };

    // Sends navigation/history commands and gives reload a short loading period.
    var sendCommand = function(command) {
        if (command === "reload") setLoading(true);
        send({ kind: "command", command: command });
        if (command === "reload") {
            setTimeout(function() { setLoading(false); }, 3000);
        }
    };

    // Moves keyboard focus to the hidden text trap or directly to the stream canvas.
    var focusBrowserInput = function() {
        if (keyTrapRef.current) {
            keyTrapRef.current.focus();
            keyTrapRef.current.value = "";
            return;
        }
        if (canvasRef.current) canvasRef.current.focus();
    };

        // Maps browser-client coordinates into CEF/canvas pixel coordinates and clamps edges.
    var eventPoint = function(e) {
        var canvas = canvasRef.current;
        if (!canvas) return { x: 0, y: 0 };
        var rect = canvas.getBoundingClientRect();
        var scaleX = canvas.width / rect.width;
        var scaleY = canvas.height / rect.height;
        return {
            x: Math.max(0, Math.min(canvas.width, Math.round((e.clientX - rect.left) * scaleX))),
            y: Math.max(0, Math.min(canvas.height, Math.round((e.clientY - rect.top) * scaleY)))
        };
    };

    // Normalizes DOM mouse button numbers to CEF mouse button names.
    var mouseButton = function(button) {
        if (button === 1) return "middle";
        if (button === 2) return "right";
        return "left";
    };

    // Converts mouse press, release, and movement events to stream commands.
    var sendMouse = function(e, type) {
        e.preventDefault();
        var point = eventPoint(e);
        send({
            kind: "mouse",
            type: type,
            x: point.x,
            y: point.y,
            button: mouseButton(e.button),
            buttons: type === "mouseMoved" ? e.buttons : e.buttons || (type === "mouseReleased" ? 0 : 1),
            clickCount: e.detail || 1,
            modifiers: (e.altKey ? 1 : 0) | (e.ctrlKey ? 2 : 0) | (e.metaKey ? 4 : 0) | (e.shiftKey ? 8 : 0)
        });
        focusBrowserInput();
    };

    // Prevents page scrolling and forwards wheel deltas to CEF.
    var sendWheel = function(e) {
        e.preventDefault();
        var point = eventPoint(e);
        send({
            kind: "mouse",
            type: "mouseWheel",
            x: point.x,
            y: point.y,
            button: "none",
            buttons: 0,
            deltaX: e.deltaX,
            deltaY: e.deltaY
        });
    };

    // Packs modifier keys into CEF's bitmask representation.
    var modifiers = function(e) {
        return (e.altKey ? 1 : 0) | (e.ctrlKey ? 2 : 0) | (e.metaKey ? 4 : 0) | (e.shiftKey ? 8 : 0);
    };

    // Forwards key down/up events while preventing browser-reserved navigation keys.
    var sendKey = function(e, type) {
        var textTrapActive = keyTrapRef.current && document.activeElement === keyTrapRef.current;
        var printable = e.key && e.key.length === 1 && type === "keyDown" && !textTrapActive;
        send({
            kind: "key",
            type: type,
            key: e.key,
            code: e.code,
            text: printable ? e.key : "",
            keyCode: e.keyCode || e.which || 0,
            modifiers: modifiers(e)
        });
        
        var preventKeys = ["Backspace", "Delete", "Enter", "Tab", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " ", "Space"];
        if (preventKeys.indexOf(e.key) >= 0 || printable) {
            e.preventDefault();
        }
    };

    // Sends composition/text-entered value through a hidden input trap, then clears it.
    var sendTextInput = function(e) {
        var text = e.currentTarget.value;
        if (text) {
            send({ kind: "text", text: text });
            e.currentTarget.value = "";
            e.preventDefault();
        }
    };

    // Establish the stream on mount and release every socket/timer/frame resource on unmount.
    (0, externalReact.useEffect)(function() {
        connectStream();
        return function() {
            if (reconnectRef.current) clearTimeout(reconnectRef.current);
            if (frameRequestRef.current) cancelAnimationFrame(frameRequestRef.current);
            if (heartbeatIntervalRef.current) clearInterval(heartbeatIntervalRef.current);
            if (wsRef.current) wsRef.current.close();
        };
    }, []);

    // Resend canvas dimensions after connection or on browser window resize.
    (0, externalReact.useEffect)(function() {
        var onResize = function() {
            var canvas = canvasRef.current;
            if (!canvas) return;
            var rect = canvas.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0) {
                send({ kind: "resize", width: Math.round(rect.width), height: Math.round(rect.height) });
            }
        };
        window.addEventListener("resize", onResize);
        onResize();
        return function() { window.removeEventListener("resize", onResize); };
    }, [connected]);

    // Main browser layout: toolbar, quick links, stream canvas, text trap, and overlays.
    return /* @__PURE__ */ (0, import_jsx_runtime50.jsxs)("div", { className: "browser-container", children: [
        // Toolbar contains navigation, address entry, and connection status.
        /* @__PURE__ */ (0, import_jsx_runtime50.jsxs)("div", { className: "browser-toolbar", children: [
            /* @__PURE__ */ (0, import_jsx_runtime50.jsxs)("div", { className: "browser-nav-buttons", children: [
                /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("button", { className: "browser-nav-btn", onClick: function() { return sendCommand("back"); }, disabled: !connected, children: "◀" }),
                /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("button", { className: "browser-nav-btn", onClick: function() { return sendCommand("forward"); }, disabled: !connected, children: "▶" }),
                /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("button", { className: "browser-nav-btn", onClick: function() { return sendCommand("reload"); }, disabled: !connected, children: "RE" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime50.jsxs)("div", { className: "browser-url-bar", children: [
                /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("span", { className: "browser-url-icon", children: "URL" }),
                /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("input", {
                    type: "text",
                    className: "browser-url-input",
                    value: urlInput,
                    onChange: function(e) { return setUrlInput(e.target.value); },
                    onFocus: function() { editingUrlRef.current = true; },
                    onBlur: function() { editingUrlRef.current = false; },
                    onKeyDown: function(e) {
                        if (e.key === "Enter") {
                            editingUrlRef.current = false;
                            navigateTo();
                        }
                    },
                    placeholder: "Enter URL",
                    disabled: !connected
                }),
                /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("button", { className: "browser-nav-btn", onClick: function() { return navigateTo(); }, disabled: !connected, children: "GO" })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime50.jsxs)("div", { className: "browser-cef-status", children: [
                /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("span", { className: "browser-cef-status-dot" + (connected ? " browser-cef-status-dot--connected" : "") }),
                /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("span", { className: "browser-cef-status-text", children: status })
            ] })
        ] }),
        // Quick links are preset navigation targets exposed as compact buttons.
        /* @__PURE__ */ (0, import_jsx_runtime50.jsxs)("div", { className: "browser-quick-links", children: [
            /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("button", { className: "browser-quick-btn", onClick: function() { return navigateTo("https://www.bilibili.com"); }, disabled: !connected, children: "Bilibili" }),
            /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("button", { className: "browser-quick-btn", onClick: function() { return navigateTo("https://www.bing.com"); }, disabled: !connected, children: "Bing" }),
            /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("button", { className: "browser-quick-btn", onClick: function() { return navigateTo("https://charts.navigraph.com"); }, disabled: !connected, children: "Navigraph" }),
            /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("button", { className: "browser-quick-btn", onClick: function() { return navigateTo("https://www.simbrief.com"); }, disabled: !connected, children: "SimBrief" })
        ] }),
        // Stream area contains the CEF canvas and hidden keyboard text trap.
        /* @__PURE__ */ (0, import_jsx_runtime50.jsxs)("div", { className: "browser-content", ref: contentRef, children: [
            /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("canvas", {
                ref: canvasRef,
                className: "browser-stream-canvas",
                tabIndex: 0,
                onMouseDown: function(e) { return sendMouse(e, "mousePressed"); },
                onMouseUp: function(e) { return sendMouse(e, "mouseReleased"); },
                onMouseMove: function(e) { return sendMouse(e, "mouseMoved"); },
                onWheel: sendWheel,
                onContextMenu: function(e) { e.preventDefault(); e.stopPropagation(); return false; },
                onKeyDown: function(e) { return sendKey(e, "keyDown"); },
                onKeyUp: function(e) { return sendKey(e, "keyUp"); }
            }),
            /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("textarea", {
                ref: keyTrapRef,
                className: "browser-key-trap",
                autoCapitalize: "off",
                autoComplete: "off",
                autoCorrect: "off",
                spellCheck: false,
                onInput: sendTextInput,
                onKeyDown: function(e) { return sendKey(e, "keyDown"); },
                onKeyUp: function(e) { return sendKey(e, "keyUp"); }
            }),
            loading && /* @__PURE__ */ (0, import_jsx_runtime50.jsxs)("div", { className: "browser-loading-overlay", children: [
                /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("div", { className: "browser-loading-spinner", children: /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("div", { className: "spinner" }) })
            ] }),
            !connected && !loading && /* @__PURE__ */ (0, import_jsx_runtime50.jsxs)("div", { className: "browser-empty browser-stream-empty", children: [
                /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("div", { className: "browser-empty-title", children: status }),
                /* @__PURE__ */ (0, import_jsx_runtime50.jsx)("div", { className: "browser-empty-hint", children: "Run CEF/cef.bat to start browser" })
            ] })
        ] })
    ] });
};
// Exported components are available to the EFB integration for feature registration.
var FeatureModules = { NeteaseMusic: NeteaseMusic, PDFViewer: PDFViewer, CEFBrowser: CEFBrowser };
// Copyright (c) 2026 ASTSIM
