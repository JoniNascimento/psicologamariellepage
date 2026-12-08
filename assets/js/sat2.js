if (!window.SAT2) {
	window.SAT2 = {
		baseUrl: '',
		default: {},
		utm: {},
		token: null,
		beforeSend: null,
		once: {},
		currentSession: null,
		initialized: false,
		uuid: function () {
			var dt = new Date().getTime();
			var uuid = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
				var r = (dt + Math.random() * 16) % 16 | 0;
				dt = Math.floor(dt / 16);
				if (c == 'x') {
					return r.toString(16);
				} else {
					return (r & 0x3 | 0x8).toString(16);
				}
			});
			return uuid;
		},
		fillSessionId: function () {
			if (this.currentSession !== null) {
				return;
			}

			if (!('localStorage' in window)) {
				this.currentSession = false;
				return;
			}

			const cacheKey = 'sat2.session';
			var exists = this.getTTL(cacheKey);

			var now = new Date();
			const ttl = 30 * 60 * 1000; // 30 minutos

			if (exists) {
				this.currentSession = JSON.parse(exists);

				if ('id' in this.currentSession && 'date' in this.currentSession) {
					this.setTTL(cacheKey, exists, ttl);
					this.currentSession.first = false;
					return;
				}
			}

			this.currentSession = {
				id: this.token,
				date: now.toJSON(),
				first: true,
			}
			this.setTTL(cacheKey, JSON.stringify(this.currentSession), ttl);
		},
		setTTL: function (key, value, ttl) {
			const now = new Date();

			const item = {
				value: value,
				ttl: now.getTime() + ttl,
			};

			localStorage.setItem(key, JSON.stringify(item));
		},
		getTTL: function (key) {
			const itemStr = localStorage.getItem(key);
			if (itemStr === null) {
				return null;
			}

			const item = JSON.parse(itemStr);
			const now = new Date();

			if (now.getTime() > item.ttl) {
				localStorage.removeItem(key);
				return null;
			}
			return item.value;
		},
		log: function (pass, skipOnce) {
			skipOnce = !!skipOnce;

			if (typeof pass !== 'object') {
				throw new Error("Formato de parâmetro incorreto: " + (typeof pass) + " (esperado: object)");
			}

			if (Array.isArray(pass) && pass.length === 0) {
				return;
			}

			if (
				window.navigator.userAgent.indexOf('+http://www.google.com/bot.html') !== -1 ||
				window.navigator.userAgent.indexOf('+http://www.bing.com/bingbot.htm') !== -1 ||
				window.navigator.userAgent.indexOf('+http://ahrefs.com/robot/') !== -1
			) {
				return;
			}

			var generated = {};
			this.fillSessionId();

			if (this.currentSession) {
				generated.session = this.currentSession;
			}

			if (Object.keys(this.utm).length > 0) {
				generated.utm = this.utm;
			}

			if ('viewport' in generated === false) {
				generated.viewport = {};
			}

			if ('width' in generated.viewport === false) {
				generated.viewport.width = window.innerWidth;
			}

			if ('height' in generated.viewport === false) {
				generated.viewport.height = window.innerHeight;
			}

			if (Array.isArray(pass)) {
				var batch = [];

				for (var log of pass) {
					var final = $.extend({}, this.default, generated, log);

					var json = JSON.stringify(final);

					if (this.once[json]) {
						continue;
					}

					if (typeof this.beforeSend == 'function') {
						this.beforeSend.call(this, final);
						json = JSON.stringify(final);
					}

					if (!skipOnce) {
						this.once[json] = true;
					}
					this.currentSession.first = false;
					batch.push(json);
				}

				if (batch.length === 0) {
					return;
				}

				$.ajax({
					method: 'post',
					async: true,
					cache: false,
					data: { json: batch },
					url: window.SAT2.baseUrl + 'sat2/logV2Batch'
				});
			} else {
				var final = $.extend({}, this.default, generated, pass);

				var json = JSON.stringify(final);

				if (this.once[json]) {
					return;
				}

				if (typeof this.beforeSend == 'function') {
					this.beforeSend.call(this, final);
					json = JSON.stringify(final);
				}

				if (!skipOnce) {
					this.once[json] = true;
				}
				this.currentSession.first = false;

				if ('_internal' in final && final._internal) {
					localStorage.setItem('sat2.pendingLog', json);
				} else {
					$.ajax({
						method: 'post',
						async: true,
						cache: false,
						data: { json: json },
						url: window.SAT2.baseUrl + 'sat2/logV2'
					});
				}
			}
		},
		debug: function () {
			$('body').addClass('sat2-border');

			$('body').append('<style>' +
			'body.sat2-border [data-sat2] {outline: 2px solid red !important; outline-offset: -2px !important}' +
			'body.sat2-border [data-sat2]:hover {outline: 2px solid lime !important; outline-offset: -2px !important}' +
			'body.sat2-border [data-sat2]:active,[data-sat2]:focus {outline: 2px solid purple !important; outline-offset: -2px !important}' +
			'body.sat2-border [data-sat2-template] {outline: 2px solid orange !important; outline-offset: -2px !important}' +
			'</style>');
		},
		initialize: function () {
			if (this.initialized) {
				console.log('SAT2 already initialized');
				return;
			}

			this.initialized = true;
			this.fillSessionId();

			var utm = sessionStorage.getItem('sat2.utm');
			try {
				var parsed = JSON.parse(utm);
				if (parsed === null || typeof parsed !== 'object') {
					throw "Error";
				}
				this.utm = parsed;
			} catch {
				this.utm = {};
			}

			if ('URLSearchParams' in window) {
				var qs = new URLSearchParams(location.search);

				if (qs.has('utm_source') && qs.get('utm_source')) this.utm.utm_source = qs.get('utm_source');
				if (qs.has('utm_medium') && qs.get('utm_medium')) this.utm.utm_medium = qs.get('utm_medium');
				if (qs.has('utm_campaign') && qs.get('utm_campaign')) this.utm.utm_campaign = qs.get('utm_campaign');
				if (qs.has('utm_term') && qs.get('utm_term')) this.utm.utm_term = qs.get('utm_term');
				if (qs.has('utm_content') && qs.get('utm_content')) this.utm.utm_content = qs.get('utm_content');
			}
			sessionStorage.setItem('sat2.utm', JSON.stringify(this.utm));

			$(document.body).on('click.sat2 auxclick.sat2', '[data-sat2]', function (e) {
				var data = $(e.currentTarget).data('sat2');
				SAT2.log(data);
			});

			var pendingLog = localStorage.getItem('sat2.pendingLog');
			if (pendingLog) {
				localStorage.removeItem('sat2.pendingLog');
				$.ajax({
					method: 'post',
					async: true,
					cache: false,
					data: { json: pendingLog },
					url: window.SAT2.baseUrl + 'sat2/logV2'
				});
			}

			if (localStorage.getItem('sat2debug')) {
				window.SAT2.debug();
			}
		}
	};
}
